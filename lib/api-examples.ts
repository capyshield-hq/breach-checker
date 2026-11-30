// API example snippets shown in the terminal panel. Plain TS so they can be run in a check.

export type ApiMode = "password" | "email";
export type Lang = "curl" | "python" | "javascript";

export const LANGS: [Lang, string][] = [["curl", "cURL"], ["python", "Python"], ["javascript", "JavaScript"]];
export const DEFAULT_BASE = "https://capyshield-hq.github.io/breach-checker";

const SHA256_JS = `const sha256 = async (text) => {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
};`;

// Each snippet was run against a local build: leaked/clean passwords, disposable/regular domains
export const EXAMPLES: Record<ApiMode, Record<Lang, (base: string) => string>> = {
  password: {
    curl: (base) => `BASE="${base}"

# Hash locally; only the first 3 characters are sent
hash=$(printf '%s' 'iloveyou' | shasum -a 256 | cut -c1-64)
curl -s "$BASE/api/password/\${hash:0:3}.txt" \\
  | grep -qx "\${hash:3}" && echo "Leaked" || echo "Not found"`,
    python: (base) => `import hashlib, urllib.request

BASE = "${base}"

def is_leaked(password: str) -> bool:
    h = hashlib.sha256(password.encode()).hexdigest()
    # Only the first 3 characters of the hash are sent
    url = f"{BASE}/api/password/{h[:3]}.txt"
    with urllib.request.urlopen(url) as res:
        return h[3:] in res.read().decode().split()

print(is_leaked("iloveyou"))  # True`,
    javascript: (base) => `// Node 18+ (.mjs) or the browser
const BASE = "${base}";
${SHA256_JS}

const hash = await sha256("iloveyou");
// Only the first 3 characters of the hash are sent
const prefix = hash.slice(0, 3);
const res = await fetch(\`\${BASE}/api/password/\${prefix}.txt\`);
const lines = (await res.text()).split("\\n");
console.log(lines.includes(hash.slice(3))); // true`,
  },
  email: {
    curl: (base) => `BASE="${base}"

# Checks the exact domain; see Python for parent domains
domain=temp-mail.org
prefix=$(printf '%s' "$domain" | shasum -a 256 | cut -c1-2)
curl -s "$BASE/api/email/$prefix.txt" \\
  | grep -qx "$domain" && echo "Disposable" || echo "Not listed"`,
    python: (base) => `import hashlib, urllib.request

BASE = "${base}"

def is_disposable(email: str) -> bool:
    labels = email.rsplit("@", 1)[-1].strip().lower().split(".")
    # Also check parents: a.b.temp-mail.org -> temp-mail.org
    for i in range(len(labels) - 1):
        domain = ".".join(labels[i:])
        prefix = hashlib.sha256(domain.encode()).hexdigest()[:2]
        url = f"{BASE}/api/email/{prefix}.txt"
        with urllib.request.urlopen(url) as res:
            if domain in res.read().decode().split():
                return True
    return False

print(is_disposable("user@temp-mail.org"))  # True`,
    javascript: (base) => `// Node 18+ (.mjs) or the browser
const BASE = "${base}";
${SHA256_JS}

async function isDisposable(email) {
  const host = email.split("@").pop().trim().toLowerCase();
  const labels = host.split(".");
  // Also check parents: a.b.temp-mail.org -> temp-mail.org
  for (let i = 0; i < labels.length - 1; i++) {
    const domain = labels.slice(i).join(".");
    const prefix = (await sha256(domain)).slice(0, 2);
    const res = await fetch(\`\${BASE}/api/email/\${prefix}.txt\`);
    const lines = (await res.text()).split("\\n");
    if (lines.includes(domain)) return true;
  }
  return false;
}

console.log(await isDisposable("user@temp-mail.org")); // true`,
  },
};

export const ENDPOINTS: Record<ApiMode, { path: string; note: string }> = {
  password: { path: "GET /api/password/{sha256[0:3]}.txt", note: "Returns the rest of every leaked hash with that prefix, one per line" },
  email: { path: "GET /api/email/{sha256(domain)[0:2]}.txt", note: "Returns every throwaway domain in that bucket, one per line" },
};
