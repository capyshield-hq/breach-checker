"""
Merge community disposable email blocklists into public/data/disposable-domains.json.

One entry per domain, sorted. A subdomain of a listed domain is dropped: every lookup (the app's findDisposable and
the API examples) walks the parent domains, so `x.mailinator.com` is already caught by `mailinator.com`. A source
that fails or comes back far too short stops the run instead of shrinking the list.
"""

import json
import re
import urllib.request
from pathlib import Path

# Keep in sync with EMAIL_SOURCES in app/checker.tsx (shown on the About the data tab)
# (url, minimum domains expected: a guard against a truncated download)
SOURCES = [
    # Curated, low false positives (used by PyPI)
    (
        "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf",
        1_000,
    ),
    # Aggregates many public lists, much wider coverage. Its normal list only: the strict one also holds forwarding
    # and freemail services real people sign up with.
    (
        "https://raw.githubusercontent.com/disposable/disposable-email-domains/master/domains.txt",
        10_000,
    ),
]
DOMAIN = re.compile(r"^[a-z0-9.-]+\.[a-z0-9-]+$")
OUTPUT_PATH = (
    Path(__file__).parent.parent / "public" / "data" / "disposable-domains.json"
)

# Always present, even if every source drops it; the UI sample and tests rely on it
ALWAYS_BLOCK = {"temp-mail.org"}

# Never flag mainstream providers, whatever an upstream list says
NEVER_BLOCK = {
    "163.com",
    "126.com",
    "aol.com",
    "fastmail.com",
    "gmail.com",
    "gmx.com",
    "gmx.de",
    "gmx.net",
    "googlemail.com",
    "hey.com",
    "hotmail.com",
    "icloud.com",
    "live.com",
    "mac.com",
    "mail.com",
    "mail.ru",
    "me.com",
    "msn.com",
    "naver.com",
    "outlook.com",
    "pm.me",
    "proton.me",
    "protonmail.com",
    "qq.com",
    "tuta.io",
    "tutanota.com",
    "web.de",
    "yahoo.com",
    "yandex.com",
    "yandex.ru",
    "zoho.com",
}


def fetch_domains(url: str) -> set[str]:
    req = urllib.request.Request(url, headers={"User-Agent": "BreachChecker-Build/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        lines = resp.read().decode("utf-8").splitlines()
    return {d for d in (line.strip().lower() for line in lines) if DOMAIN.match(d)}


def covered_by_parent(domain: str, listed: set[str]) -> bool:
    labels = domain.split(".")
    return any(".".join(labels[i:]) in listed for i in range(1, len(labels) - 1))


def main():
    domains = set(ALWAYS_BLOCK)
    for url, minimum in SOURCES:
        found = fetch_domains(url)
        if len(found) < minimum:
            raise SystemExit(
                f"Only {len(found):,} domains from {url}; expected at least {minimum:,}"
            )
        print(f"{len(found):,} domains from {url}")
        domains |= found
    domains -= NEVER_BLOCK
    merged = len(domains)
    domains = {d for d in domains if not covered_by_parent(d, domains)}
    print(f"Dropped {merged - len(domains):,} subdomains of listed domains")
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(sorted(domains), separators=(",", ":")) + "\n")
    print(f"Wrote {len(domains):,} domains to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
