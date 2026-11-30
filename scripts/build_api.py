"""
Build the static lookup API into public/api/ (generated in CI, not committed).

  /api/password/{first 3 hex of SHA-256(password)}.txt  remaining 61 hex chars, one per line
  /api/email/{first 2 hex of SHA-256(domain)}.txt       full domains, one per line

Callers send only a hash prefix, so the server never learns the password
(the same k-anonymity model as Have I Been Pwned's range API).
"""

import hashlib
import json
import shutil
from collections import defaultdict
from pathlib import Path

from build_filter import WORDLIST_URL, download_wordlist

ROOT = Path(__file__).parent.parent
API_DIR = ROOT / "public" / "api"
DOMAINS_PATH = ROOT / "public" / "data" / "disposable-domains.json"
PASSWORD_PREFIX = 3  # 4,096 files of ~360 hashes each
EMAIL_PREFIX = 2  # 256 files of ~430 domains each


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def write_buckets(
    directory: Path, prefix_len: int, buckets: dict[str, set[str]]
) -> None:
    directory.mkdir(parents=True)
    # Every prefix gets a file, so a lookup never 404s
    for n in range(16**prefix_len):
        prefix = f"{n:0{prefix_len}x}"
        lines = sorted(buckets.get(prefix, ()))
        (directory / f"{prefix}.txt").write_text("".join(f"{line}\n" for line in lines))


def main():
    shutil.rmtree(API_DIR, ignore_errors=True)

    passwords: dict[str, set[str]] = defaultdict(set)
    for pw in download_wordlist(WORDLIST_URL):
        h = sha256_hex(pw)
        passwords[h[:PASSWORD_PREFIX]].add(h[PASSWORD_PREFIX:])
    write_buckets(API_DIR / "password", PASSWORD_PREFIX, passwords)

    emails: dict[str, set[str]] = defaultdict(set)
    for domain in json.loads(DOMAINS_PATH.read_text()):
        emails[sha256_hex(domain)[:EMAIL_PREFIX]].add(domain)
    write_buckets(API_DIR / "email", EMAIL_PREFIX, emails)

    # Self-check: the same samples the site uses
    def leaked(pw: str) -> bool:
        h = sha256_hex(pw)
        lines = (
            (API_DIR / "password" / f"{h[:PASSWORD_PREFIX]}.txt").read_text().split()
        )
        return h[PASSWORD_PREFIX:] in lines

    def listed(domain: str) -> bool:
        path = API_DIR / "email" / f"{sha256_hex(domain)[:EMAIL_PREFIX]}.txt"
        return domain in path.read_text().split()

    assert leaked("iloveyou") and not leaked("truly-unique-phrase-99")
    assert listed("temp-mail.org") and not listed("gmail.com")

    size = sum(f.stat().st_size for f in API_DIR.rglob("*.txt"))
    print(f"Wrote {API_DIR} ({size / 1024 / 1024:.1f} MB)")


if __name__ == "__main__":
    main()
