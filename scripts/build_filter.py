"""
Build Bloom filter from breached password wordlist.
Downloads the SecLists darkc0de.txt wordlist, deduplicates,
computes optimal m and k for p=0.0001 (0.01% FP rate),
writes public/data/passwords.bloom and public/data/bloom-meta.json.
"""

import hashlib
import json
import math
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

# Configuration
WORDLIST_URL = "https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords/darkc0de.txt"
BLOOM_PATH = Path(__file__).parent.parent / "public" / "data" / "passwords.bloom"
META_PATH = Path(__file__).parent.parent / "public" / "data" / "bloom-meta.json"
FALSE_POSITIVE_RATE = 0.0001  # 0.01%
MAX_BLOOM_SIZE = 15 * 1024 * 1024  # 15 MB limit


def download_wordlist(url: str) -> list[str]:
    """Download and return unique passwords from wordlist."""
    print(f"Downloading wordlist from {url}...")
    req = urllib.request.Request(url, headers={"User-Agent": "BreachChecker-Build/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        content = resp.read().decode("utf-8", errors="ignore")
    # Split lines, strip, deduplicate, filter empty
    passwords = list(
        dict.fromkeys(line.strip() for line in content.splitlines() if line.strip())
    )
    print(f"  Loaded {len(passwords):,} unique passwords")
    return passwords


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


def main():
    passwords = download_wordlist(WORDLIST_URL)
    n = len(passwords)
    m, k = optimal_bloom_params(n, FALSE_POSITIVE_RATE)
    print(f"Bloom params: n={n:,}, m={m:,} bits ({m / 8 / 1024 / 1024:.2f} MB), k={k}")
    print(f"Theoretical FP rate: {FALSE_POSITIVE_RATE * 100:.4f}%")

    bloom = build_bloom(passwords, m, k)

    # Write binary bloom filter
    BLOOM_PATH.parent.mkdir(parents=True, exist_ok=True)
    BLOOM_PATH.write_bytes(bloom)
    print(f"Wrote {BLOOM_PATH} ({len(bloom):,} bytes)")

    # Write metadata
    meta = {
        "m": m,
        "k": k,
        "count": n,
        "falsePositiveRate": FALSE_POSITIVE_RATE,
        "updatedAt": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "source": WORDLIST_URL,
    }
    META_PATH.write_text(json.dumps(meta, indent=2) + "\n")
    print(f"Wrote {META_PATH}")
    print("Done.")


if __name__ == "__main__":
    main()
