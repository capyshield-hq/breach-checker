import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findDisposable, parseEmail, probeBloom, sha256, toHex } from "./checks.ts";

const data = new URL("../public/data/", import.meta.url);
const meta = JSON.parse(readFileSync(new URL("bloom-meta.json", data), "utf8"));
const bloom = new Uint8Array(readFileSync(new URL("passwords.bloom", data)));
const domains = new Set<string>(JSON.parse(readFileSync(new URL("disposable-domains.json", data), "utf8")));

const breached = async (pw: string) => probeBloom(await sha256(pw), meta, bloom).every((p) => p.set);

test("sha256 matches a known vector", async () => {
  assert.equal(toHex(await sha256("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("bloom filter agrees with scripts/build_filter.py", async () => {
  assert.equal(bloom.length, Math.ceil(meta.m / 8));
  assert.equal(await breached("iloveyou"), true);
  // Common passwords the old darkc0de-only list missed
  for (const pw of ["password123", "qwerty123", "admin123", "Passw0rd!"]) assert.equal(await breached(pw), true, pw);
  assert.equal(await breached("truly-unique-phrase-99"), false);
});

test("email parsing", () => {
  assert.equal(parseEmail("  Alex@Gmail.com "), "gmail.com");
  assert.equal(parseEmail("no-at-sign"), null);
  assert.equal(parseEmail("a@b"), null);
  assert.equal(parseEmail("a b@c.com"), null);
  assert.equal(parseEmail("a@b@c.com"), null);
  assert.equal(parseEmail("a@c.com."), null);
});

test("disposable lookup walks parent domains", () => {
  assert.equal(findDisposable("inbox.sub.temp-mail.org", domains), "temp-mail.org");
  assert.equal(findDisposable("gmail.com", domains), null);
  // Whole labels only: no partial-name or bare-TLD matches
  assert.equal(findDisposable("nottemp-mail.org", new Set(["temp-mail.org"])), null);
  assert.equal(findDisposable("example.org", new Set(["org"])), null);
});

// Guards the committed output of scripts/update_domains.py
test("disposable list: broad coverage, mainstream providers never blocked", () => {
  assert.ok(domains.size > 50_000, `only ${domains.size} domains, did a source fail?`);
  for (const d of ["temp-mail.org", "tempmail.com", "temp-mail.io", "mailinator.com", "yopmail.com"]) {
    assert.ok(domains.has(d), `${d} should be blocked`);
  }
  for (const d of ["gmail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com", "proton.me", "protonmail.com"]) {
    assert.equal(domains.has(d), false, `${d} must never be blocked`);
  }
});

test("disposable list: sorted, one entry per domain, no subdomain of a listed domain", () => {
  const list: string[] = JSON.parse(readFileSync(new URL("disposable-domains.json", data), "utf8"));
  assert.equal(domains.size, list.length, "no duplicates");
  assert.deepEqual(list, [...list].sort(), "sorted");
  const covered = list.filter((d) => {
    const labels = d.split(".");
    for (let i = 1; i < labels.length - 1; i++) if (domains.has(labels.slice(i).join("."))) return true;
    return false;
  });
  assert.deepEqual(covered.slice(0, 5), [], "already caught through its parent domain");
});
