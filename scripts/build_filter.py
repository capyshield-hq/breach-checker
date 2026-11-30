"""
Build the password Bloom filter from the leaked-password wordlists below.
Merges and deduplicates them, computes optimal m and k for p=0.0001
(0.01% FP rate), and writes public/data/passwords.bloom and bloom-meta.json.
Files are only rewritten when the filter actually changes, so the weekly
CI run doesn't commit a new 5 MB file for nothing.
"""

import hashlib
import json
import math
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

SECLISTS = "https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords"
# (display name, raw URL). Shown on the About the data tab via bloom-meta.json.
SOURCES = [
    # Top 1M from ~1 billion leaked credentials (ignis-sec/Pwdb-Public, MIT)
    ("Pwdb top 1M", f"{SECLISTS}/Common-Credentials/Pwdb_top-1000000.txt"),
    # Yearly most-used password lists
    (
        "Most used 2025",
        f"{SECLISTS}/Common-Credentials/2025-199_most_used_passwords.txt",
    ),
    (
        "Most used 2024",
        f"{SECLISTS}/Common-Credentials/2024-197_most_used_passwords.txt",
    ),
    (
        "Most used 2023",
        f"{SECLISTS}/Common-Credentials/2023-200_most_used_passwords.txt",
    ),
    # Classic cracking dictionary, kept for coverage
    ("darkc0de", f"{SECLISTS}/darkc0de.txt"),
]
BLOOM_PATH = Path(__file__).parent.parent / "public" / "data" / "passwords.bloom"
META_PATH = Path(__file__).parent.parent / "public" / "data" / "bloom-meta.json"
FALSE_POSITIVE_RATE = 0.0001  # 0.01%
MAX_BLOOM_SIZE = 15 * 1024 * 1024  # 15 MB limit


def download_wordlist(url: str) -> list[str]:
    """Download one wordlist: stripped, non-empty lines."""
    req = urllib.request.Request(url, headers={"User-Agent": "BreachChecker-Build/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        content = resp.read().decode("utf-8", errors="ignore")
    return [line.strip() for line in content.splitlines() if line.strip()]


def load_passwords() -> list[str]:
    """All sources merged and deduplicated, in source order. Shared with build_api.py."""
    merged: dict[str, None] = {}
    for name, url in SOURCES:
        words = download_wordlist(url)
        merged.update(dict.fromkeys(words))
        print(f"  {name}: {len(words):,} passwords ({len(merged):,} unique so far)")
    return list(merged)


def optimal_bloom_params(n: int, p: float) -> tuple[int, int]:
    """
    Compute optimal m (bits) and k (hash functions) for Bloom filter.
    m = -n * ln(p) / (ln(2)^2)
    k = m/n * ln(2)
    """
    if n == 0:
        return 0, 0
    m = math.ceil(-n * math.log(p) / (math.log(2) ** 2))
    k = max(1, round(m / n * math.log(2)))
    # Cap m to MAX_BLOOM_SIZE * 8 bits
    max_m = MAX_BLOOM_SIZE * 8
    if m > max_m:
        m = max_m
        k = max(1, round(m / n * math.log(2)))
    return m, k


def build_bloom(passwords: list[str], m: int, k: int) -> bytearray:
    """Build Bloom filter bit array from passwords using double hashing."""
    bloom = bytearray((m + 7) // 8)
    total = len(passwords)
    for i, pw in enumerate(passwords):
        if i % 500000 == 0:
            print(f"  Processing {i:,}/{total:,}...")
        # SHA-256 of password (UTF-8, preserve spaces)
        digest = hashlib.sha256(pw.encode("utf-8")).digest()
        # Use two 64-bit chunks as h1, h2 (big-endian)
        h1 = int.from_bytes(digest[:8], "big")
        h2 = int.from_bytes(digest[8:16], "big")
        # Double hashing: (h1 + i * h2) % m for i in 0..k-1
        for j in range(k):
            bit_idx = (h1 + j * h2) % m
            bloom[bit_idx // 8] |= 1 << (bit_idx % 8)
    return bloom


def page_url(raw_url: str) -> str:
    """raw.githubusercontent.com/{owner}/{repo}/{branch}/path -> github.com page."""
    owner, repo, branch, path = raw_url.removeprefix(
        "https://raw.githubusercontent.com/"
    ).split("/", 3)
    return f"https://github.com/{owner}/{repo}/blob/{branch}/{path}"


def main():
    print("Downloading wordlists...")
    passwords = load_passwords()
    n = len(passwords)
    m, k = optimal_bloom_params(n, FALSE_POSITIVE_RATE)
    print(f"Bloom params: n={n:,}, m={m:,} bits ({m / 8 / 1024 / 1024:.2f} MB), k={k}")

    bloom = build_bloom(passwords, m, k)

    if BLOOM_PATH.exists() and BLOOM_PATH.read_bytes() == bloom:
        print("Filter unchanged; leaving files as they are.")
        return

    BLOOM_PATH.parent.mkdir(parents=True, exist_ok=True)
    BLOOM_PATH.write_bytes(bloom)
    print(f"Wrote {BLOOM_PATH} ({len(bloom):,} bytes)")

    meta = {
        "m": m,
        "k": k,
        "count": n,
        "falsePositiveRate": FALSE_POSITIVE_RATE,
        "updatedAt": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "sources": [{"name": name, "url": page_url(url)} for name, url in SOURCES],
    }
    META_PATH.write_text(json.dumps(meta, indent=2) + "\n")
    print(f"Wrote {META_PATH}")


if __name__ == "__main__":
    main()
