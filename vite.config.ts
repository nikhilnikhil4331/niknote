import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

function gscVerificationPlugin(verificationToken?: string): Plugin {
  const cleanToken = verificationToken?.trim();
  return {
    name: "niknote-gsc-verification",
    transformIndexHtml(html) {
      if (!cleanToken || cleanToken.includes("REPLACE_WITH")) {
        return html;
      }
      const safeToken = cleanToken.replace(/["<>]/g, "");
      return html.replace(
        "</head>",
        `  <meta name="google-site-verification" content="${safeToken}" />\n</head>`,
      );
    },
  };
}

function niknoteLocalAIPlugin(): Plugin {
  const attach = (middlewares: any) => {
    middlewares.use("/api/ai", async (req: any, res: any) => {
      try {
        const mod = await import("./api/ai");
        const handler = mod.default;
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const bodyBuf = Buffer.concat(chunks);
        // Keep the query string (?probe=1 etc.) — connect strips the mount path
        // from req.url, so prefer originalUrl when it exists.
        const pathWithQuery = req.originalUrl || `/api/ai${req.url || ""}`;
        const url = `http://${req.headers.host || "localhost"}${pathWithQuery}`;
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (typeof v === "string") headers.set(k, v);
          else if (Array.isArray(v)) headers.set(k, v.join(", "));
        }
        const controller = new AbortController();
        res.on("close", () => controller.abort());

        const webReq = new Request(url, {
          method: req.method || "GET",
          headers,
          body: req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS" ? undefined : bodyBuf,
          signal: controller.signal,
        });

        const webRes = await handler(webReq);
        res.statusCode = webRes.status;
        webRes.headers.forEach((v, k) => res.setHeader(k, v));

        if (!webRes.body) {
          res.end();
          return;
        }
        const reader = webRes.body.getReader();
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
        res.end();
      } catch (err: any) {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
        }
        res.end(JSON.stringify({ error: err?.message || "Internal AI error" }));
      }
    });
  };

  return {
    name: "niknote-local-ai-endpoint",
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

/**
 * Copies every ONNX Runtime WebAssembly build into the output.
 *
 * Rollup only emits the wasm variant that the static import graph can reach,
 * and for `onnxruntime-web` that is `ort-wasm-simd-threaded.jsep.wasm` — the
 * JSEP build. Study Studio needs a second, different file at runtime:
 *
 *   Kokoro         → the JSEP build (it asks for WebGPU-capable ops)
 *   Supertonic     → `ort-wasm-simd-threaded.wasm`, because it pins
 *                    numThreads: 1 and cannot use the threaded/JSEP build
 *
 * Without this, the Hindi voice fails at load with a 404 for a file that was
 * never copied — a failure that only appears the first time a reader opens a
 * Devanagari study sheet, which is exactly the path least likely to be tested
 * by hand. Copying both is ~41 MB of build output that never enters the
 * browser unless a model is actually loaded.
 */
function onnxRuntimeWasmPlugin(): Plugin {
  return {
    name: 'niknote-onnxruntime-wasm',
    apply: 'build',
    async closeBundle() {
      const fs = await import('node:fs/promises');
      const src = path.resolve(__dirname, 'node_modules/onnxruntime-web/dist');
      const out = path.resolve(__dirname, 'dist/assets');
      let names: string[] = [];
      try {
        names = await fs.readdir(src);
      } catch {
        return; // package absent: nothing to copy, and not this plugin's job to say so
      }
      const wasm = names.filter((n) => n.endsWith('.wasm'));
      if (wasm.length === 0) return;
      await fs.mkdir(out, { recursive: true });
      await Promise.all(
        wasm.map(async (name) => {
          const target = path.join(out, name);
          // Rollup already emitted a content-hashed copy of one variant. Always
          // write the canonical name too, because onnxruntime-web resolves its
          // wasm by that name at runtime and knows nothing about hashes.
          await fs.copyFile(path.join(src, name), target);
        }),
      );
    },
  };
}

// https://vitejs.org/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
  // Only explicitly public settings are exposed by Vite. Provider secrets may
  // still have historical VITE_* names in the hosting environment; never
  // expose them, even if a client module accidentally reads import.meta.env.
  envPrefix: [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
    'VITE_GA_MEASUREMENT_ID',
    'VITE_META_PIXEL_ID',
    'VITE_GSC_VERIFICATION',
    'VITE_NIKAI_REMOTE_AI_URL',
  ],
  server: {
    host: "0.0.0.0",
    port: 8080,
    allowedHosts: true,
    cors: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    allowedHosts: true as any,
  },
  plugins: [
    react(),
    niknoteLocalAIPlugin(),
    gscVerificationPlugin(env.VITE_GSC_VERIFICATION),
    onnxRuntimeWasmPlugin(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['src/lib/*.test.ts', 'node_modules/**'],
    css: false,

    // ============================================================
    // WHY THIS IS CAPPED
    //
    // The suite is ~123 files, most of them jsdom + React. On a 2-core CI
    // runner Vitest's default pool forks one worker per core *per file* as the
    // queue drains, and at this size the fork storm kills the job.
    //
    // Two forks is the cap. An earlier version of this comment claimed a
    // 2-fork cap had "solved" a failure on main (run 47366508224). It had not:
    // that run's failure was never a fork storm. The gate could not see the
    // suite-level crash it was looking at and reported "no failing test", which
    // is why the wrong layer got blamed. The gate is fixed now
    // (scripts/vitest-failures.mjs — it reports suite-level failures and their
    // message); this cap stays because it is still the right setting for a
    // 2-core runner, not because it was a fix.
    //
    // A fixed pool is slower by a few seconds and deterministic. The pool is
    // also recycled per file rather than per worker, so a leaked jsdom document
    // in one suite cannot accumulate into the next one's heap.
    // ============================================================
    pool: 'forks',
    poolOptions: {
      forks: {
        maxForks: 2,
        minForks: 1,
        isolate: true,
      },
    },
    // Retry is deliberately NOT used: a flaky test should be fixed, not hidden.
    testTimeout: 15_000,
    hookTimeout: 20_000,
  },
  build: {
    rollupOptions: {
      output: {
        // Group by only what the very first paint needs. Naming a heavy
        // library here (pdf, charts, supabase, markdown) makes Rollup emit a
        // *static* vendor chunk, and Vite then <link rel=modulepreload>s it on
        // every page — including the marketing homepage, which used to pull
        // 607 KB of jsPDF and 412 KB of recharts before its first paint.
        // Everything else stays split by the route that lazily imports it.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (/[\\/]@radix-ui[\\/]/.test(id)) return 'vendor-ui';
        },
      },
    },
    target: 'es2020',
    minify: true,
    sourcemap: false,
    chunkSizeWarningLimit: 600,
  },
  };
});
