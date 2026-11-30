// Pure lookup logic. No DOM, no network: callers pass in the loaded datasets.

export type BloomMeta = {
  m: number;
  k: number;
  count: number;
  falsePositiveRate: number;
  updatedAt: string;
  sources: { name: string; url: string }[];
};

export type Probe = { bit: number; set: boolean };

export async function sha256(text: string): Promise<Uint8Array> {
  // UTF-8, leading and trailing spaces preserved (matches scripts/build_filter.py)
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Double hashing over two big-endian 64-bit chunks: bit_i = (h1 + i * h2) % m
export function probeBloom(digest: Uint8Array, meta: Pick<BloomMeta, "m" | "k">, bloom: Uint8Array): Probe[] {
  const view = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const h1 = view.getBigUint64(0, false);
  const h2 = view.getBigUint64(8, false);
  const m = BigInt(meta.m);
  const probes: Probe[] = [];
  for (let i = 0; i < meta.k; i++) {
    const bit = Number((h1 + BigInt(i) * h2) % m);
    probes.push({ bit, set: (bloom[bit >> 3] & (1 << (bit & 7))) !== 0 });
  }
  return probes;
}

export function parseEmail(input: string): string | null {
  const match = input.trim().toLowerCase().match(/^[^\s@]+@([^\s@]+\.[^\s@.]+)$/);
  return match ? match[1] : null;
}

// Checks the domain and every parent: a.b.temp-mail.org → b.temp-mail.org → temp-mail.org
export function findDisposable(domain: string, blocklist: Set<string>): string | null {
  const parts = domain.split(".");
  for (let i = 0; i <= parts.length - 2; i++) {
    const candidate = parts.slice(i).join(".");
    if (blocklist.has(candidate)) return candidate;
  }
  return null;
}
