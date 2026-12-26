<div align="center">

<img src="app/icon.svg" alt="Breach Checker logo" width="88" height="88">

# Breach Checker

**Check if a password has leaked, or if an email is a throwaway, without sending either anywhere.**

[![Deploy](https://github.com/capyshield-hq/breach-checker/actions/workflows/deploy.yml/badge.svg)](https://github.com/capyshield-hq/breach-checker/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2e7d55)](LICENSE)
[![Free API](https://img.shields.io/badge/API-free%2C%20no%20key-2e7d55)](#free-api)
[![GitHub stars](https://img.shields.io/github/stars/capyshield-hq/breach-checker?style=flat&color=2e7d55)](https://github.com/capyshield-hq/breach-checker/stargazers)

[**Open the app**](https://capyshield-hq.github.io/breach-checker/) · [Free API](#free-api) · [How it works](#how-it-works) · [Report an issue](https://github.com/capyshield-hq/breach-checker/issues)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="Breach Checker: the password checker beside cURL, Python and JavaScript API examples" width="840">
</picture>

</div>

## Features

- **Password check:** compares against 2,372,485 leaked and commonly used passwords, including the top million from about a billion leaked credentials. Hashing and lookup happen on your device, and the list is checked for updates weekly.
- **Throwaway email check:** matches against about 94,000 disposable email services, including their subdomains. The list refreshes weekly.
- **Free API:** static endpoints for cURL, Python, JavaScript or anything that speaks HTTP. No key, CORS enabled, and only a hash prefix is ever sent.
- **Private by design:** a strict Content Security Policy, no analytics, no cookies, and nothing you type is stored.
- **Free to host:** a static Next.js export on GitHub Pages, deployed by GitHub Actions.
- **Light and dark:** follows your system theme, with a manual switch.

## Free API

Base URL: `https://capyshield-hq.github.io/breach-checker`

| Endpoint | Returns |
| --- | --- |
| `GET /api/password/{sha256(password)[0:3]}.txt` | The remaining 61 hex characters of every leaked password hash with that prefix, one per line (~580 lines) |
| `GET /api/email/{sha256(domain)[0:2]}.txt` | Every throwaway domain in that bucket, one per line (~370 lines) |

```bash
BASE="https://capyshield-hq.github.io/breach-checker"

hash=$(printf '%s' 'iloveyou' | shasum -a 256 | cut -c1-64)   # or sha256sum
curl -s "$BASE/api/password/${hash:0:3}.txt" \
  | grep -qx "${hash:3}" && echo "Leaked" || echo "Not found"
```

```python
import hashlib, urllib.request

BASE = "https://capyshield-hq.github.io/breach-checker"


def is_leaked(password: str) -> bool:
    h = hashlib.sha256(password.encode()).hexdigest()
    with urllib.request.urlopen(f"{BASE}/api/password/{h[:3]}.txt") as res:
        return h[3:] in res.read().decode().split()
```

The app shows the full set of examples, including the email check in JavaScript, next to the checker.

- **Private:** you hash locally and send only the first characters of the hash, the same k-anonymity model as Have I Been Pwned's range API.
- **Exact:** these lists have no false matches, unlike the in-browser Bloom filter. Every prefix has a file, so a lookup never 404s.
- **Email:** also check parent domains (`a.b.temp-mail.org` → `b.temp-mail.org` → `temp-mail.org`). The Python and JavaScript examples in the app do this.
- **Limits:** the files are generated in CI by `scripts/build_api.py` (about 142 MB, 4,352 files) and aren't committed. GitHub Pages has a soft limit of 100 GB of transfer a month and no per-caller rate limit.

## How it works

- **Password:** the input is hashed with Web Crypto (`crypto.subtle.digest("SHA-256", …)`) and checked against a [Bloom filter](https://en.wikipedia.org/wiki/Bloom_filter) of the leaked passwords held in memory (`public/data/passwords.bloom`, 5.4 MB). The result shows the 13 filter bits it probed. A single empty bit proves the password isn't in the list. If all bits are set, it is, with a 0.01% chance of a false match.
- **Email:** the domain and every parent domain are looked up in a `Set` built from `public/data/disposable-domains.json` (2 MB, about 0.7 MB compressed).

The lookup logic lives in [`lib/checks.ts`](lib/checks.ts) as pure functions. The UI is in [`app/`](app).

## Getting started

Requires Node.js 22.18+ (24 recommended) and npm.

```bash
git clone https://github.com/capyshield-hq/breach-checker.git
cd breach-checker
npm install
npm run dev      # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Lookup logic against the real datasets (`node --test`) |
| `npm run lint` | TypeScript type check |
| `npm run build` | Static export to `./out` |
| `npm start` | Serve `./out` at http://localhost:3000 |
| `npm run api` | Generate `public/api/` locally (downloads the password list) |

Web Crypto needs a secure context, so open the page over `localhost` or HTTPS, not `file://`.

<details>
<summary>Preview exactly what GitHub Pages serves</summary>

```bash
PAGES_BASE_PATH=/breach-checker npm run build
mkdir -p /tmp/site && rm -rf /tmp/site/breach-checker && cp -R out /tmp/site/breach-checker
python3 -m http.server 8000 -d /tmp/site   # http://localhost:8000/breach-checker/
```

</details>

## Deployment

The setup follows [nextjs/deploy-github-pages](https://github.com/nextjs/deploy-github-pages):

- `next.config.ts` sets `output: "export"` and reads `basePath` from `PAGES_BASE_PATH`.
- `.github/workflows/deploy.yml` runs `actions/configure-pages`, which supplies the base path (`/breach-checker`, or empty with a custom domain). It then runs the tests, generates the API, builds, and publishes `./out` with `actions/deploy-pages`.

**One-time setup:** Settings → Pages → Build and deployment → Source: **GitHub Actions**. After that, every push to `main` deploys.

| Workflow | Trigger | What it does |
| --- | --- | --- |
| [`deploy.yml`](.github/workflows/deploy.yml) | Push to `main`, after **Update data**, manual | Test, generate the API, build, deploy |
| [`update-data.yml`](.github/workflows/update-data.yml) | Sundays 00:00 UTC, manual | Refresh the email list and rebuild the password filter; commit whatever changed |

Commits pushed with `GITHUB_TOKEN` don't trigger `push` workflows, so `deploy.yml` also listens for `workflow_run` on **Update data**.

## Data

| Data | Source | License |
| --- | --- | --- |
| Leaked passwords: top 1M from ~1 billion leaked credentials | [`Pwdb_top-1000000.txt`](https://github.com/danielmiessler/SecLists/blob/master/Passwords/Common-Credentials/Pwdb_top-1000000.txt) in [SecLists](https://github.com/danielmiessler/SecLists), from [ignis-sec/Pwdb-Public](https://github.com/ignis-sec/Pwdb-Public) | MIT |
| Most used passwords, 2023–2025 | [`Common-Credentials/20xx-*_most_used_passwords.txt`](https://github.com/danielmiessler/SecLists/tree/master/Passwords/Common-Credentials) in SecLists | MIT |
| Password cracking dictionary | [`darkc0de.txt`](https://github.com/danielmiessler/SecLists/blob/master/Passwords/darkc0de.txt) in SecLists | MIT |
| Throwaway email domains, curated | [disposable-email-domains/disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) | CC0 1.0 |
| Throwaway email domains, aggregated | [disposable/disposable-email-domains](https://github.com/disposable/disposable-email-domains) | MIT |

- **Passwords:** the lists above are merged and deduplicated into 2,372,485 passwords. To add a list, append it to `SOURCES` in `scripts/build_filter.py`; the API and the About the data tab pick it up automatically.
- **Not published as plain text:** the leaked passwords appear only as the site's Bloom filter and the API's SHA-256 hashes. The app's About the data tab links the same sources.
- **Regenerating:**

  ```bash
  python3 scripts/update_domains.py   # public/data/disposable-domains.json (both email lists, merged)
  python3 scripts/build_filter.py     # public/data/passwords.bloom + bloom-meta.json (all password lists, merged)
  ```

- **Never-block list:** `update_domains.py` has a `NEVER_BLOCK` set that keeps mainstream providers such as gmail.com and outlook.com off the list, whatever the sources say. To add a source, append its URL to `SOURCES` there and to `EMAIL_SOURCES` in `app/checker.tsx`.
- **Bloom filter:** CI rebuilds it weekly, and it's only rewritten (and committed) when the merged lists actually change. If you change `m`, `k` or the hashing in `build_filter.py`, update `probeBloom` in `lib/checks.ts` to match; `npm test` catches a mismatch.

## Privacy

The page sets a Content Security Policy with `connect-src 'self'`, so it can only fetch its own static files. Password and email checks make no requests at all, which you can confirm in DevTools → Network.

- Fonts are self-hosted by `next/font` at build time. There are no CDNs and no analytics.
- The one third-party request is the GitHub star badge image from `img.shields.io`. It's an image, not a fetch, and it carries nothing you type.
- `script-src` allows `'unsafe-inline'` because Next.js static export inlines its hydration payload.
- Inputs are never stored. `localStorage` holds only your theme choice (`theme` = `light` or `dark`).

## Contributing

Issues and pull requests are welcome. Before committing, set up the hooks:

```bash
pip install pre-commit      # or: brew install pre-commit
pre-commit install
pre-commit run --all-files
```

[`.pre-commit-config.yaml`](.pre-commit-config.yaml) checks whitespace, line endings, YAML/JSON, merge conflict markers, private keys and files over 8 MB. It also runs `ruff` on `scripts/`, `npm run lint` when TypeScript changes, and `npm test` when `lib/` or `public/data/` changes.

<details>
<summary>Project structure</summary>

```
app/
  layout.tsx          CSP, fonts, pre-paint theme script
  page.tsx            Top bar, hero, footer (password count read at build time)
  checker.tsx         Password / Email / About the data tabs, beside the API terminal
  api-terminal.tsx    cURL / Python / JavaScript examples, follows the active tab
  theme-switch.tsx    System / light / dark switch
  icons.tsx           Inline Lucide icons and the Breach Checker mark
  icon.svg            Logo and favicon
  globals.css         Design tokens for both themes and all styles
lib/
  checks.ts           SHA-256, Bloom probe, email parsing, disposable lookup
  checks.test.ts      Tests against public/data
  api-examples.ts     The API snippets shown on the page
public/data/          Static datasets served alongside the page
scripts/              Python data builders, plus build_api.py for public/api/
docs/                 README screenshots
.github/workflows/    deploy.yml, update-data.yml
.pre-commit-config.yaml
next.config.ts        output: "export", basePath from PAGES_BASE_PATH
```

</details>

## License

[MIT](LICENSE) © CapyShield HQ. Built by [CapyShield](https://capyshield.com).
