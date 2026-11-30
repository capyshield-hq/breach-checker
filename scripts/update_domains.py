"""
Merge community disposable email blocklists into public/data/disposable-domains.json.
"""

import json
import urllib.request
from pathlib import Path

# Keep in sync with EMAIL_SOURCES in app/checker.tsx (shown on the About the data tab)
SOURCES = [
    # Curated, low false positives (used by PyPI)
    "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf",
    # Aggregates many public lists, much wider coverage
    "https://raw.githubusercontent.com/disposable/disposable-email-domains/master/domains.txt",
]
OUTPUT_PATH = (
    Path(__file__).parent.parent / "public" / "data" / "disposable-domains.json"
)

# Always present, even if every source drops it; the UI sample and tests rely on it
ALWAYS_BLOCK = {"temp-mail.org"}

# Never flag mainstream providers, whatever an upstream list says
NEVER_BLOCK = {
    "163.com",
    "aol.com",
    "fastmail.com",
    "gmail.com",
    "gmx.com",
    "gmx.de",
    "googlemail.com",
    "hey.com",
    "hotmail.com",
    "icloud.com",
    "live.com",
    "mail.ru",
    "me.com",
    "naver.com",
    "outlook.com",
    "pm.me",
    "proton.me",
    "protonmail.com",
    "qq.com",
    "tutanota.com",
    "web.de",
    "yahoo.com",
    "yandex.ru",
    "zoho.com",
}


def fetch_domains(url: str) -> set[str]:
    req = urllib.request.Request(url, headers={"User-Agent": "BreachChecker-Build/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        lines = resp.read().decode("utf-8").splitlines()
    return {
        line.strip().lower()
        for line in lines
        if line.strip() and not line.startswith("#")
    }


def main():
    domains = set(ALWAYS_BLOCK)
    for url in SOURCES:
        found = fetch_domains(url)
        print(f"{len(found):,} domains from {url}")
        domains |= found
    domains -= NEVER_BLOCK
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(sorted(domains), separators=(",", ":")) + "\n")
    print(f"Wrote {len(domains):,} domains to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
