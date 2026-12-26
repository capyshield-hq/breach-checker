# Product Requirements Document (PRD): Breach Checker

| Document Metadata | Details |
| --- | --- |
| **Product Name** | **Breach Checker** |
| **Organization / Creator** | [CapyShield HQ](https://capyshield.com) (`[github.com/capyshield-hq/breach-checker](https://github.com/capyshield-hq/breach-checker)`) |
| **Status** | Implemented |
| **Deployment Target** | GitHub Pages (100% Static Web Application) |
| **Tech Stack** | Next.js (static export), React, TypeScript, plain CSS, Web Crypto API, Python 3 (data pipeline), GitHub Actions |
| **Privacy Guarantee** | Zero outbound user-input network requests; 100% client-side execution |

---

## 1. Executive Summary

### 1.1 Problem Statement

Users and developers frequently need to verify whether a password has appeared in public data breaches or whether an email address belongs to a disposable/temporary provider (such as `temp-mail.org`). Existing online checkers require transmitting raw passwords, partial hashes, or email addresses to third-party servers, introducing privacy risks, external dependencies, rate limits, and latency.

### 1.2 Product Vision

**Breach Checker** is a minimalist, single-purpose, zero-backend security utility created by **CapyShield HQ** (`capyshield.com`) and hosted on **GitHub Pages**. All password breach checks and disposable email validations run entirely inside the user's browser against pre-compiled static datasets bundled in the repository—guaranteeing **zero outbound telemetry or third-party API calls** when validating user inputs.

### 1.3 Success Metrics

* **Zero Input Telemetry:** 0 network requests initiated upon typing or submitting passwords/emails (verifiable via Browser DevTools Network tab).
* **Asset Load Time:** Initial load (HTML, JS chunks, `passwords.bloom`, `disposable-domains.json`) loads in `< 2.5s` on a standard 4G connection (total compressed transfer size `< 15 MB`).
* **Lookup Latency:** Client-side password Bloom filter lookup completes in `< 5 ms`; disposable email lookup completes in `< 1 ms`.
* **Data Freshness:** The disposable email blocklist refreshes weekly via GitHub Actions and the site redeploys automatically. The star count is live via the shields.io badge.

---

## 2. Target Audience & User Personas

1. **Privacy-Conscious End Users:** Individuals checking if their passwords appear in common leak wordlists who refuse to send any password data or hash prefixes over the network.
2. **Developers & QA Engineers:** Builders verifying email domains against throwaway providers (`temp-mail.org`, `guerrillamail.com`, etc.) or testing password hygiene offline.
3. **Security & DevSecOps Practitioners:** Engineers seeking an auditable, open-source static utility by CapyShield HQ where every line of client code and dataset generation script is inspectable.

---

## 3. System Architecture & Data Pipeline

The system is strictly decoupled into an **Offline/CI Build Pipeline** and a **Static Client Runtime**.

```text
[Build Pipeline: Local / GitHub Actions]
   ├── Password Wordlists (SecLists) ──▶ build_filter.py  ──▶ public/data/passwords.bloom + bloom-meta.json
   └── Disposable Domain Lists      ──▶ update_domains.py ──▶ public/data/disposable-domains.json
                                                                    │
                                                          (Committed to Repo)
                                                                    ▼
[GitHub Pages CDN (Static Hosting)]
   └── Serves the Next.js static export (./out) and /data/* static assets
                                                                    │
                                                         (Cached in Browser)
                                                                    ▼
[Client Browser Runtime (100% Offline Execution)]
   ├── Password Input ──▶ Web Crypto SHA-256 ──▶ Bitwise Bloom Check ──▶ Inline Result Box
   └── Email Input    ──▶ Domain/Subdomain Parser ──▶ Set Lookup     ──▶ Inline Result Box

```

---

## 4. UI/UX Design Specification

One centered page in the spirit of a security product landing: a quiet top bar, a short hero, and one checker card. Neutral surfaces carry one green accent, and the richness goes into a single moment: the Bloom filter probe row in the password result.

### 4.1 Visual System

* **Themes:** System (default), Light and Dark, chosen with a three-way switch in the top bar. The choice is stored in `localStorage` (`theme`) and applied before first paint.
* **Dark (ink):** page `#050816`, card `#0b1020`, raised `#141a2c`, text `#eef0f5` / `#a3a9b8` / `#7a8296`.
* **Light (green-tinted paper):** page `#f8faf9`, card `#ffffff`, raised `#f1f4f2`, text `#0e1a15` / `#4a5751` / `#66736d`.
* **Backdrop:** a soft green light from the top center, a faint 48px grid that fades out toward the edges, and a weaker green light in the bottom right corner.
* **Accent:** green `#2e7d55` for primary buttons (white text, 5:1 contrast). Accent ink is `#4cc38a` on dark and `#1f7a4d` on light.
* **Semantic:** good `#4cc38a` / `#16a34a`, bad `#e5484d` / `#dc2626`, warn `#e2a336` / `#b45309`.
* **Type:** Geist for the interface, Geist Mono for counts, digests and meta. Weights 400 and 500, sentence case, no tracked uppercase labels.
* **Icons:** Lucide line icons inlined as SVG, 16px, 1.5 stroke.
* **Mark:** a magnifying glass over three password dots (•••), white on a green rounded tile: "checking a password". The same drawing is used for the favicon, header and hero.

### 4.2 Top Bar

* **Left:** the mark and the `Breach Checker` wordmark, with a small uppercase `by CapyShield` line beneath it. Both this logo and the hero lockup link to the GitHub repo in a new tab.
* **Right:** the System / Light / Dark switch, then a GitHub link with a live star-count badge from `img.shields.io`.

### 4.3 Hero

* The navbar lockup (mark, `Breach Checker`, `by CapyShield`) a step larger, then the one-line headline `Has your password leaked?`.
* Two-line subhead in plain language: `See if your password is among N that attackers already know. It's checked on your device and never sent anywhere.` N is read from `bloom-meta.json` at build time.
* The hero is kept compact so the whole checker card sits above the fold on a 900px-tall laptop screen.
* Four pill badges with a check icon: `Never sent online`, `Never saved`, `Free and open source`, `Free API, no key needed`.
* **Copy rule:** write for non-technical readers. Technical terms (SHA-256, Bloom filter, hash) appear only in secondary detail, and are explained when they do.

### 4.4 Checker Card (`max-width: 560px`)

* **Header:** a segmented control with `Password` / `Email` / `About the data`, plus the signature status dot (`Getting ready` → `Ready`, or `Couldn't load`).
* **Password:** label and live `N chars` counter, an input with clear and show/hide controls, samples `iloveyou` (in the list) and `truly-unique-phrase-99` (not in the list), and the primary button `Check password`, which also submits on Enter.
  * *Found:* `This password has been leaked`, telling the user to stop using it. All k probe cells are filled, followed by the password's fingerprint (SHA-256) and the false-alarm chance.
  * *Not found:* `Not found in any leak we know of`, plus a reminder to use long, unique passwords. The first empty probe cell is outlined as the proof.
* **Email:** label and `N throwaway services` count, an input with a mail icon and clear button, samples `alex@gmail.com` and `user@temp-mail.org`, and the button `Check email`. The hint notes that the list is updated weekly. Verdicts are `Throwaway email address` (naming the matched service), `Looks like a regular email address`, or `That doesn't look like an email address`.
* **About the data:** known passwords checked, spots looked up per password, chance of a false alarm, download size, password list updates (Checked weekly), password list last changed (date), password sources (each list, linked), throwaway email services, email list updates (Weekly), email sources (both lists, linked), and data sent about you (None).
* Check buttons stay disabled until the datasets are in memory.

### 4.5 API Terminal

* On desktop it sits to the right of the checker card; below 900px it stacks underneath.
* It's dark in both themes, like a real terminal, with `cURL` / `Python` / `JavaScript` tabs and a Copy button.
* It follows the card's mode: password examples for Password and About the data, email examples for Email.
* The examples use the address the page is served from. Every line fits in 64 characters; narrow screens scroll sideways rather than wrapping code.
* The footer names the endpoint (`GET /api/password/{sha256[0:3]}.txt` or `GET /api/email/{sha256(domain)[0:2]}.txt`) and says it's free, needs no key, and has CORS enabled.

### 4.6 Footer

Centered directly under the card: `© YEAR Breach Checker by CapyShield HQ · MIT licensed · Hosted on GitHub Pages`, with a `View source code on GitHub` link on the line below.

## 5. Functional Requirements

### 5.1 Password Breach Checker Engine (`FR-1`)

* **FR-1.1 Client-Side SHA-256 Hashing:** Encode raw password input as UTF-8 (preserving leading/trailing spaces) and compute digest via `crypto.subtle.digest("SHA-256", data)`. Never persist inputs in `localStorage`, `sessionStorage`, cookies, URL query strings, or `console.log`.
* **FR-1.2 Bitwise Bloom Filter Lookup:** Load `public/data/passwords.bloom` (`ArrayBuffer` -> `Uint8Array`) and `bloom-meta.json` (`m`, `k`, `count`, `updatedAt`). Compute `k` bit indices via double hashing (`(h1 + i * h2) % m` using two big-endian 64-bit chunks of the SHA-256 digest) and check bit flags in memory.
* **FR-1.3 Sample Chip Injection:** Clicking `iloveyou` or `truly-unique-phrase-99` populates the input field, updates the `N chars` counter, and runs the check immediately.

### 5.2 Disposable Email Validator Engine (`FR-2`)

* **FR-2.1 Normalization & Parsing:** Trim whitespace, lowercase input, require exactly one `@` and a domain containing a dot (`local@domain.tld`), and extract the domain.
* **FR-2.2 Hierarchical Domain Matching:** Load `public/data/disposable-domains.json` into a JavaScript `Set` for $O(1)$ lookup. Check the exact domain and every parent domain down to the last two labels (e.g., `inbox.sub.temp-mail.org` checks `inbox.sub.temp-mail.org`, `sub.temp-mail.org`, and `temp-mail.org`).

### 5.3 GitHub Star Badge (`FR-3`)

* **FR-3.1:** The top bar links to `https://github.com/capyshield-hq/breach-checker` and shows the live star count as an `img.shields.io` badge image. Images are not affected by `connect-src`, so no star-sync pipeline or committed star count is needed. The badge request carries nothing the user typed.

### 5.4 Free Static API (`FR-5`)

* **FR-5.1:** `scripts/build_api.py` runs in CI before the build and writes `public/api/`, which is not committed:
  * `password/{3 hex}.txt`: SHA-256 suffixes of the leaked passwords, split into 4,096 files.
  * `email/{2 hex}.txt`: disposable domains, split into 256 files.
* **FR-5.2:** Callers send only a hash prefix (k-anonymity), so passwords never leave the caller's machine. Every prefix has a file, so lookups never 404.
* **FR-5.3:** The script exits with an error unless its self-check passes: `iloveyou` and `temp-mail.org` are found, and `truly-unique-phrase-99` and `gmail.com` are not.

### 5.5 Automated Data Build Pipeline (`FR-4`)

* **FR-4.1 Bloom Filter Script (`scripts/build_filter.py`):** Downloads and merges the password lists in `SOURCES` (SecLists `Pwdb_top-1000000.txt`, the 2023–2025 most-used lists and `darkc0de.txt`; 2,372,485 unique entries), deduplicates them, computes optimal `m` and `k` for `p = 0.0001` (`0.01%` false-positive rate), and writes `public/data/passwords.bloom` (`< 15 MB`; 5.4 MB today) and `public/data/bloom-meta.json`, which lists the sources. Files are only rewritten when the filter changes. `build_api.py` uses the same loader, so the API and the filter always match.
* **FR-4.2 Disposable Domain Script (`scripts/update_domains.py`):** Merges two open-source blocklists: `disposable-email-domains/disposable-email-domains` (curated) and `disposable/disposable-email-domains` (an aggregator). It normalizes and deduplicates them, keeps only valid domain names, stops if a source returns fewer domains than expected (a truncated download must never shrink the list), drops any subdomain of a listed domain (every lookup walks the parent domains, so it adds nothing), always includes `temp-mail.org` (used by the UI sample), and removes a `NEVER_BLOCK` set of mainstream providers (gmail.com, outlook.com, proton.me, …) to guard against upstream false positives. It writes ~109,000 sorted domains to `public/data/disposable-domains.json` (~0.7 MB compressed).
* **FR-4.3 Scheduled GitHub Action (`.github/workflows/update-data.yml`):** Runs weekly (`cron: '0 0 * * 0'`) to refresh `public/data/disposable-domains.json` and rebuild the password filter, and commits whatever changed. `deploy.yml` redeploys on completion via `workflow_run`.
* **FR-4.4 Deployment (`.github/workflows/deploy.yml`):** On push to `main`, it runs `npm test` and a Next.js static export (`output: "export"`, `basePath` from `actions/configure-pages`), then publishes `./out` with `actions/deploy-pages`. This follows [nextjs/deploy-github-pages](https://github.com/nextjs/deploy-github-pages).

---

## 6. Non-Functional Requirements

### 6.1 Security & Content Security Policy

`app/layout.tsx` sets a `<meta http-equiv="Content-Security-Policy">`:

```text
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self';
img-src 'self' data: https://img.shields.io; connect-src 'self'; form-action 'none'; base-uri 'self'
```

* `connect-src 'self'` is the privacy guarantee: the page can only fetch its own static files, and checks make no requests at all.
* `'unsafe-inline'` scripts are required because the Next.js static export inlines its hydration payload. Dev mode also adds `'unsafe-eval'` for React Refresh.
* Fonts are self-hosted by `next/font`. The only third-party request is the shields.io star badge image.
* **HTTPS enforcement:** Web Crypto needs a secure context. Outside one (for example `file://`), the card shows instructions to run `npm run dev`.

### 6.2 GitHub Pages Performance Constraints

* Keep `public/data/passwords.bloom` under `15 MB` (well below GitHub's `100 MB` file limit and `1 GB` site limit).
* Load `/data/*` assets asynchronously on initial page load; disable check buttons until the corresponding dataset finishes loading into memory, then switch the card status dot to `Ready`.

---

## 7. Repository Structure

```text
breach-checker/
├── .github/workflows/
│   ├── deploy.yml           # Test, generate API, static export, deploy to Pages
│   └── update-data.yml      # Weekly email list and password filter refresh
├── app/
│   ├── layout.tsx           # CSP, fonts, pre-paint theme script
│   ├── page.tsx             # Top bar, hero, footer
│   ├── checker.tsx          # Password / Email / About the data card (client)
│   ├── api-terminal.tsx     # cURL / Python / JavaScript API examples
│   ├── theme-switch.tsx     # System / light / dark switch
│   ├── icons.tsx            # Inline Lucide icons and the mark
│   ├── icon.svg             # Favicon
│   └── globals.css          # Tokens for both themes and all styles
├── lib/
│   ├── checks.ts            # SHA-256, Bloom probe, email parsing, disposable lookup
│   ├── checks.test.ts       # node --test against public/data
│   └── api-examples.ts      # API snippets shown on the page
├── public/data/
│   ├── passwords.bloom      # Bloom filter (5.4 MB)
│   ├── bloom-meta.json      # { m, k, count, falsePositiveRate, updatedAt, source }
│   └── disposable-domains.json
├── scripts/
│   ├── build_filter.py      # Merges password lists, builds the Bloom filter
│   ├── update_domains.py    # Builds the disposable domain list
│   └── build_api.py         # Builds public/api/ in CI
├── .pre-commit-config.yaml  # Hygiene checks, ruff, tsc, tests on commit
├── next.config.ts           # output: "export", basePath from PAGES_BASE_PATH
└── README.md
```
