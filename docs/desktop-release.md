# NikNote desktop installers

NikNote Desktop is packaged with Tauri from the same Vite app bundle used by the web/PWA. `src-tauri/tauri.conf.json` declares Windows (NSIS/MSI), macOS (DMG/app), and Linux (deb/AppImage/RPM-capable) bundles. The native installer pipeline is `.github/workflows/desktop-release.yml`.

## Build locally

1. Install Node 22, Rust stable, and the platform build prerequisites from the Tauri v2 prerequisites guide.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in your environment (these are public client configuration values, not service-role secrets).
3. Run `npm ci`, `npx tauri icon public/icons/icon-512x512.png --output src-tauri/icons`, then `npm run tauri:build`.
4. Find platform bundles under `src-tauri/target/release/bundle/`.

`npm run tauri:dev` starts the same frontend in the native shell for local development.

## Desktop shortcut and quick-note widget

The Windows NSIS installer is configured to create a `NikNote` desktop shortcut and remove it on uninstall. From the native workspace toolbar, the sticky-note button opens a frameless, resizable, always-on-top quick-note window; close it with the X and reopen it from that toolbar button. Its draft autosaves in this PC's app storage and is intentionally separate from cloud notes. The native widget and installer shortcut are part of the desktop build only; the browser/PWA install does not provide a system-level floating widget. The widget stays on top while NikNote is running; it is not a background-startup service.

## CI artifacts and signing

Run **Actions → Desktop installers → Run workflow** to get per-OS build artifacts for testing. Tag `desktop-vX.Y.Z` to build the matrix and publish its installers as a GitHub Release. The build requires the repository Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; without them, CI refuses to create a distributable that appears cloud-connected but cannot sync.

Configure signing secrets before publishing production releases:

- **Windows:** `WINDOWS_PFX_BASE64` (base64-encoded code-signing PFX) and `WINDOWS_PFX_PASSWORD`. The workflow signs generated EXE/MSI packages with SHA-256 and a trusted timestamp.
- **macOS:** `APPLE_CERTIFICATE` (base64-encoded Developer ID Application `.p12`), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_APP_PASSWORD`, and `APPLE_TEAM_ID`. The workflow signs the app bundle, rebuilds the DMG, submits it for notarization, and staples the ticket.
- **Linux:** `LINUX_RELEASE_GPG_KEY`, an ASCII-armored private key, signs a SHA-256 checksum manifest for the native packages. Linux packages do not have a single OS-vendor installer-signature scheme.

Manual workflow runs still upload unsigned packages for QA if a platform certificate is absent. **Tagged GitHub releases are gated on signing for all three platforms**; they fail instead of publishing unsigned binaries. Signing certificates, Apple developer membership/notarization credentials, and the Supabase public client configuration must be supplied by the project owner in GitHub Actions settings; none belongs in source control.

The Android APK/AAB pipeline remains in `.github/workflows/android-release.yml`; it has its own stable keystore secrets and versioning. Android home-screen shortcuts are in the native widget provider; PWA shortcuts provide quick access on supported phone and desktop launchers. The browser PWA remains available from `/download` independently of native releases.
