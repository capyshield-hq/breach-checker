# Breach Checker

[![Deploy](https://github.com/capyshield-hq/breach-checker/actions/workflows/deploy.yml/badge.svg)](https://github.com/capyshield-hq/breach-checker/actions/workflows/deploy.yml)
[![GitHub stars](https://img.shields.io/github/stars/capyshield-hq/breach-checker?style=flat-square)](https://github.com/capyshield-hq/breach-checker/stargazers)

Check whether a password appears in a leaked-password list, and whether an email uses a disposable provider, **entirely in your browser**. Nothing you type is sent anywhere. It's a static Next.js site hosted for free on GitHub Pages.

Live: https://capyshield-hq.github.io/breach-checker · Built by [CapyShield HQ](https://capyshield.com)

## How it works

- **Password:** the input is hashed with Web Crypto (`crypto.subtle.digest("SHA-256", …)`) and checked against a [Bloom filter](https://en.wikipedia.org/wiki/Bloom_filter) of 1,470,580 leaked passwords (`public/data/passwords.bloom`, 3.4 MB) held in memory. The result shows the 13 filter bits it probed. A single empty bit proves the password is not in the list. If all bits are set, it is in the list, with a 0.01% chance of a false match.
- **Email:** the domain and every parent domain (`a.b.temp-mail.org` → `b.temp-mail.org` → `temp-mail.org`) are looked up in a `Set` of ~109,000 disposable domains, refreshed weekly by CI (`public/data/disposable-domains.json`, 2 MB, ~0.7 MB compressed).

The lookup logic lives in [`lib/checks.ts`](lib/checks.ts) as pure functions. The UI is in [`app/`](app).

## Free API

Free static endpoints, no key, CORS enabled. They're served from GitHub Pages alongside the site, and the page shows ready-to-copy cURL, Python and JavaScript examples next to the checker.

| Endpoint | Returns |
| --- | --- |
| `GET /api/password/{first 3 hex chars of SHA-256(password)}.txt` | The remaining 61 hex chars of every leaked password hash with that prefix, one per line (~360 lines) |
| `GET /api/email/{first 2 hex chars of SHA-256(domain)}.txt` | Every throwaway domain in that bucket, one per line (~430 lines) |

Base URL: `https://capyshield-hq.github.io/breach-checker`.

Hash locally and send only the prefix. The server, GitHub Pages, never sees the password, the same k-anonymity model as Have I Been Pwned's range API. Every prefix has a file, so a lookup never 404s.

```bash
hash=$(printf '%s' 'iloveyou' | shasum -a 256 | cut -c1-64)   # or sha256sum
curl -s "https://capyshield-hq.github.io/breach-checker/api/password/${hash:0:3}.txt" \
  | grep -qx "${hash:3}" && echo "Leaked" || echo "Not found"
```

For email, also check parent domains (`a.b.temp-mail.org` → `b.temp-mail.org` → `temp-mail.org`). The Python and JavaScript examples on the site do this.

Unlike the Bloom filter on the page, these lists are exact, with no false matches. They're generated in CI by `scripts/build_api.py` (about 89 MB, 4,352 files) and are not committed. GitHub Pages has a soft limit of 100 GB of transfer a month and no rate limiting per caller.

## Local development

Requires Node.js 22.18+ (24 recommended) and npm.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # lookup logic against the real datasets (node --test)
npm run lint     # TypeScript type check
npm run build    # static export to ./out
npm start        # serve ./out at http://localhost:3000
npm run api      # optional: generate public/api/ locally (downloads the password list)
```

Web Crypto needs a secure context, so open the page over `localhost` or HTTPS, not `file://`.

To preview exactly what GitHub Pages serves under the repository sub-path:

```bash
PAGES_BASE_PATH=/breach-checker npm run build
mkdir -p /tmp/site && rm -rf /tmp/site/breach-checker && cp -R out /tmp/site/breach-checker
python3 -m http.server 8000 -d /tmp/site   # http://localhost:8000/breach-checker/
```

### Pre-commit hooks

[`.pre-commit-config.yaml`](.pre-commit-config.yaml) runs whitespace, end-of-file, YAML/JSON, merge conflict, private key and large-file (> 5 MB) checks, plus `ruff` lint and format for `scripts/`. It also runs `npm run lint` when TypeScript changes, and `npm test` when `lib/` or `public/data/` changes.

```bash
pip install pre-commit      # or: brew install pre-commit
pre-commit install
pre-commit run --all-files
```

## Deploying to GitHub Pages (free)

The setup follows [nextjs/deploy-github-pages](https://github.com/nextjs/deploy-github-pages):

- `next.config.ts` sets `output: "export"` and reads `basePath` from `PAGES_BASE_PATH`.
- `.github/workflows/deploy.yml` runs `actions/configure-pages`, which supplies the base path (`/breach-checker`, or empty with a custom domain). It then runs the tests, builds, and publishes `./out` with `actions/deploy-pages`.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**. After that, every push to `main` deploys.

## Workflows

| Workflow | Trigger | What it does |
| --- | --- | --- |
| [`deploy.yml`](.github/workflows/deploy.yml) | push to `main`, after **Update data**, manual | Test, generate the API, build, deploy to Pages |
| [`update-data.yml`](.github/workflows/update-data.yml) | Sundays 00:00 UTC, manual | Refresh the disposable domain list and commit it if it changed |

Commits pushed with `GITHUB_TOKEN` don't trigger `push` workflows, so `deploy.yml` also listens for `workflow_run` on **Update data**.

## Regenerating data

```bash
python3 scripts/update_domains.py   # public/data/disposable-domains.json (two community lists, merged)
python3 scripts/build_filter.py     # public/data/passwords.bloom + bloom-meta.json (SecLists darkc0de.txt)
```

`update_domains.py` merges [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) (curated) and [disposable/disposable-email-domains](https://github.com/disposable/disposable-email-domains) (wide coverage). A `NEVER_BLOCK` set keeps mainstream providers such as gmail.com and outlook.com off the list, whatever the sources say. To add a source, append its URL to `SOURCES`.

The Bloom filter isn't rebuilt by CI because the source list rarely changes. If you change `m`, `k`, or the hashing in `build_filter.py`, update `probeBloom` in `lib/checks.ts` to match. `npm test` catches a mismatch.

## Project structure

```
app/
  layout.tsx          CSP, fonts, pre-paint theme script
  page.tsx            Top bar, hero, footer (password count read at build time)
  checker.tsx         Password / Email / About the data tabs, beside the API terminal
  api-terminal.tsx    cURL / Python / JavaScript examples, follows the active tab
  theme-switch.tsx    System / light / dark switch
  icons.tsx           Inline Lucide icons and the Breach Checker mark
  icon.svg            Favicon
  globals.css         Design tokens for both themes and all styles
lib/
  checks.ts           SHA-256, Bloom probe, email parsing, disposable lookup
  checks.test.ts      Tests against public/data
  api-examples.ts     The API snippets shown on the page
public/data/          Static datasets served alongside the page
scripts/              Python data builders, plus build_api.py for public/api/
.github/workflows/    deploy.yml, update-data.yml
.pre-commit-config.yaml
next.config.ts        output: "export", basePath from PAGES_BASE_PATH
```

## Privacy

The page sets a Content Security Policy with `connect-src 'self'`, so it can only fetch its own static files. Password and email checks make no requests at all, which you can confirm in DevTools → Network.

- Fonts are self-hosted by `next/font` at build time. There are no CDNs and no analytics.
- The one third-party request is the GitHub star badge image from `img.shields.io`. It is an image, not a fetch, and it carries nothing you type.
- `script-src` allows `'unsafe-inline'` because Next.js static export inlines its hydration payload.
- Inputs are never stored. `localStorage` holds only your theme choice (`theme` = `light` or `dark`).

## Data sources

| Data | Source | License |
| --- | --- | --- |
| Leaked passwords (1,470,580) | [`darkc0de.txt`](https://github.com/danielmiessler/SecLists/blob/master/Passwords/darkc0de.txt) from [SecLists](https://github.com/danielmiessler/SecLists) by Daniel Miessler | MIT |
| Throwaway email domains, curated | [disposable-email-domains/disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) | CC0 1.0 |
| Throwaway email domains, aggregated | [disposable/disposable-email-domains](https://github.com/disposable/disposable-email-domains) | MIT |

The password list is never shipped as text. Only the Bloom filter built from it is published. The site's About the data tab links the same sources.

## License

MIT, see [LICENSE](LICENSE).
