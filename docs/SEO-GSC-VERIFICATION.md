# Google Search Console — Domain property verification for `niknote.online`

**Owner-side task. Cannot be completed from this repository.**

A **Domain** property covers `niknote.online`, `www.niknote.online`, every
subdomain and both protocols in a single property. It is verified by a **DNS
TXT record**, which is the only method that does not depend on a file staying
served or a tag staying in the HTML.

This is the recommended property type here because NikNote is hosted on Vercel
with a custom apex domain plus a `www` alias, and it is served to both
`http`→`https` redirected and `www`/apex variants. A URL-prefix property would
only cover one of those and would leave the others unmeasured.

---

## Step 0 — Check whether it is already verified

Do this first. If the property already exists and is verified, skip to §4.

1. Open <https://search.google.com/search-console>.
2. In the property selector (top-left), look for **`niknote.online`** shown with a
   *domain* icon (a globe), as distinct from `https://niknote.online/` shown
   with a URL icon.
3. If the Domain property is listed and shows no verification banner, it is
   already verified — go to §4.

**If a property exists but is unverified**, open it and take the TXT token from
Settings → Ownership verification → Domain name provider. The token looks like
`google-site-verification=AbC123...`.

**If no Domain property exists**, add one:
`Add property` → choose the **Domain** panel (left) → enter
`niknote.online` (no `https://`, no `www`, no trailing slash) → Continue.
Google shows a TXT record value. Keep that modal open.

---

## Step 1 — Where DNS for `niknote.online` is managed

**This must be confirmed by the owner before editing anything.** A TXT record
added at the wrong provider silently does nothing.

Find the authoritative nameservers:

```bash
dig +short NS niknote.online
# or, if dig is unavailable:
nslookup -type=NS niknote.online
```

The answer tells you which provider's control panel to open:

| Nameserver suffix | Provider | Where the DNS editor lives |
|---|---|---|
| `*.ns.cloudflare.com` | **Cloudflare** | dash.cloudflare.com → select `niknote.online` → **DNS → Records** |
| `*.vercel-dns.com` | **Vercel** | vercel.com → Project → **Settings → Domains** → the domain → **DNS Records** |
| `*.registrar-servers.com` | Namecheap | namecheap.com → Domain List → **Manage** → **Advanced DNS** |
| `*.domaincontrol.com` | GoDaddy | godaddy.com → My Products → DNS |
| `*.hostinger.com` / `*.hpanel` | Hostinger | hpanel → Domains → DNS Zone Editor |
| `*.bigrock.in` / `*.bigrock.com` | BigRock | bigrock.in → Manage Orders → DNS Management |
| `*.onlydomains.com`, `*.dns-parking.com` | varies (often Hostinger/IONOS) | check the registrar |

**Vercel note.** If the nameservers are `vercel-dns.com`, the domain's DNS is
managed *inside Vercel* and records are added at Project → Settings → Domains →
DNS Records, **not** at the registrar. If the nameservers point at a
third-party registrar instead, Vercel is only the host and the TXT record goes
at that registrar.

---

## Step 2 — Add the TXT record

Add **one** record. Field values depend on the provider:

### Cloudflare
1. **DNS → Records → Add record**
2. Type: `TXT`
3. Name: `@`  (Cloudflare expands this to `niknote.online`)
4. Content: the full `google-site-verification=...` string, **including** the
   `google-site-verification=` prefix
5. TTL: `Auto`
6. **Proxy status does not apply to TXT** — leave whatever is shown.
7. Save.

> If a TXT record with name `@` already exists (common — SPF, DMARC reporting,
> or a previous verification), **do not replace it.** Add a second TXT record.
> A domain can hold many TXT records at `@`; Google reads all of them and needs
> only one to match.

### Vercel (when nameservers are `vercel-dns.com`)
1. Project → **Settings → Domains** → click the domain → **DNS Records**
2. **Add** → Type `TXT` → Name `@` → Value = the full
   `google-site-verification=...` string → Save.

### GoDaddy
1. My Products → the domain → **DNS**
2. **Add New Record** → Type `TXT` → Name `@` → Value = full string → TTL `1 Hour` → Save.

### Namecheap
1. Domain List → **Manage** → **Advanced DNS**
2. **Add New Record** → Type `TXT Record` → Host `@` → Value = full string →
   TTL `Automatic` → save (green check).

### Hostinger (hPanel)
1. **Domains → DNS / Nameservers → DNS Records**
2. **Add new record** → Type `TXT` → Name `@` → Record = full string → TTL `3600`.

### BigRock
1. **Manage Orders → List/Search Orders → the domain → DNS Management**
2. **Add A/CNAME/TXT Record** → Type `TXT` → Host `@` → Value = full string → Save.

**Do not add `https://`, `www.`, or a trailing slash.** The name is the bare
host `@`; the value is the bare token string.

---

## Step 3 — Verify

DNS propagation is usually under 5 minutes but can take up to 48 hours; most
providers are visible within 10–30 minutes.

Confirm the record is live **before** pressing Verify in Google:

```bash
dig +short TXT niknote.online | grep google-site-verification
```

Expected: a line containing `google-site-verification=...`.

If it returns nothing:
- confirm it was added at the provider that actually holds the nameservers (§1);
- confirm the name is `@` and not `www`;
- wait and re-run; if you are behind a resolver cache, try
  `dig +short TXT niknote.online @8.8.8.8`.

Then in Search Console press **Verify**. On success, the property stops showing
a warning banner.

---

## Step 4 — After verification (owner, ~10 minutes, once)

1. **Submit the sitemap:** Search Console → Sitemaps → enter `sitemap.xml` →
   Submit. The full URL is <https://www.niknote.online/sitemap.xml>. It lists 21
   public pages plus blog articles.
2. **Set the preferred domain.** The site's canonical origin is
   `https://www.niknote.online` (defined in `src/lib/seoConfig.ts`), and
   `niknote.online` should 301 to it. Check that it actually does.
3. **URL Inspection → test a live URL.** Enter
   `https://www.niknote.online/` and confirm:
   - the rendered screenshot shows the real page, not an empty shell;
   - "View crawled page → HTML" contains the homepage `<h1>`;
   - the declared canonical is `https://www.niknote.online/`.
4. **Repeat for three more URLs:** `/pdf-tools`, `/flashcards`, and one blog
   article. If any shows an empty body, prerendering regressed — run
   `npm run build` and re-deploy.
5. **Bing Webmaster Tools:** <https://www.bing.com/webmasters> →
   *Import from Google Search Console*. This copies the verified property in one
   click and avoids a second DNS record.
6. **Core Web Vitals:** Search Console → Experience → Core Web Vitals. Field
   data needs ~28 days of real traffic before it appears. Until then the report
   says "Not enough data" — that is expected, not an error.

---

## Step 5 — What to expect after this

| When | What should appear |
|---|---|
| 0–3 days | Property verified; sitemap status moves to "Success"; URL Inspection works. |
| 3–14 days | Pages move from "Discovered" to "Crawled" then "Indexed". Indexing is not instant and cannot be forced. |
| 2–4 weeks | First impressions appear under Performance, even at position 60+. |
| ~28 days | Core Web Vitals field data starts reporting, if there is enough traffic. |

**Do not** use the Google Indexing API for these pages. It is documented for
`JobPosting` and `BroadcastEvent` structured data only; using it on ordinary
pages does not help and is outside its supported use.

---

## Why this cannot be done from the repository

- Verifying DNS requires the owner's registrar or DNS provider credentials.
  There is no API key for that in this project and there must not be.
- Adding a verification meta tag to `index.html` would only verify a **URL
  prefix** property for the exact host in the tag, which is narrower than the
  Domain property and would need repeating for `www` and the apex.
- Search Console has no read API without an OAuth grant from the owner. The
  `/admin/seo` dashboard therefore shows only computed registry facts and
  browser-side crawl results, and links out to Search Console for the real
  metrics.

**Never** commit a Search Console verification token to the repository as a
shortcut. It is a public identifier, not a secret, but a stale hard-coded token
in a template is the classic cause of "verification failed" later.
