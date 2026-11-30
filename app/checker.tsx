"use client";

import { useEffect, useState, type FormEvent } from "react";
import { findDisposable, parseEmail, probeBloom, sha256, toHex, type BloomMeta, type Probe } from "@/lib/checks";
import { ApiTerminal } from "./api-terminal";
import { Icon } from "./icons";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const PASSWORD_SAMPLES = ["iloveyou", "truly-unique-phrase-99"];
const EMAIL_SAMPLES = ["alex@gmail.com", "user@temp-mail.org"];
// Keep in sync with SOURCES in scripts/update_domains.py
const EMAIL_SOURCES = [
  { name: "disposable-email-domains", url: "https://github.com/disposable-email-domains/disposable-email-domains" },
  { name: "disposable", url: "https://github.com/disposable/disposable-email-domains" },
];

type Datasets = { meta: BloomMeta; bloom: Uint8Array; domains: Set<string> };
type Load = { state: "loading" } | { state: "ready"; data: Datasets } | { state: "error"; message: string };
type PasswordResult = { digest: string; probes: Probe[] };
type EmailResult = { kind: "invalid" } | { kind: "disposable"; match: string } | { kind: "ok"; domain: string };
type Tab = "password" | "email" | "dataset";

async function fetchOk(path: string) {
  const res = await fetch(`${base}${path}?v=${process.env.NEXT_PUBLIC_DATA_VERSION}`);
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res;
}

async function loadDatasets(): Promise<Datasets> {
  const [meta, bloom, domains] = await Promise.all([
    fetchOk("/data/bloom-meta.json").then((r) => r.json()),
    fetchOk("/data/passwords.bloom").then((r) => r.arrayBuffer()),
    fetchOk("/data/disposable-domains.json").then((r) => r.json()),
  ]);
  return { meta, bloom: new Uint8Array(bloom), domains: new Set(domains) };
}

const nf = new Intl.NumberFormat("en-US");

export function Checker() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [tab, setTab] = useState<Tab>("password");

  useEffect(() => {
    if (!window.isSecureContext) {
      setLoad({ state: "error", message: "This page needs a secure connection (https). If you're running it yourself, use npm run dev and open http://localhost:3000" });
      return;
    }
    loadDatasets().then(
      (data) => setLoad({ state: "ready", data }),
      (err: Error) => setLoad({ state: "error", message: err.message }),
    );
  }, []);

  const data = load.state === "ready" ? load.data : null;
  const tabs: [Tab, string][] = [["password", "Password"], ["email", "Email"], ["dataset", "About the data"]];

  return (
    <div className="workspace">
      <section className="card" aria-label="Checker">
        <div className="card-head">
          <div className="segmented" role="tablist" aria-label="Mode">
            {tabs.map(([id, label]) => (
              <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <Status load={load} />
        </div>

        <div className="card-body" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "password" && <PasswordPanel data={data} />}
          {tab === "email" && <EmailPanel data={data} />}
          {tab === "dataset" && <DatasetPanel data={data} />}
          {load.state === "error" && <p className="error">{load.message}</p>}
        </div>
      </section>
      <ApiTerminal mode={tab === "email" ? "email" : "password"} />
    </div>
  );
}

function Status({ load }: { load: Load }) {
  const text = { loading: "Getting ready", ready: "Ready", error: "Couldn't load" }[load.state];
  return (
    <span className="status" data-state={load.state} role="status">
      <span className="dot" aria-hidden="true" />
      {text}
    </span>
  );
}

function PasswordPanel({ data }: { data: Datasets | null }) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [result, setResult] = useState<PasswordResult | null>(null);

  async function check(value: string) {
    if (!data || !value) return;
    const digest = await sha256(value);
    setResult({ digest: toHex(digest), probes: probeBloom(digest, data.meta, data.bloom) });
  }

  function update(value: string) {
    setPassword(value);
    setResult(null);
  }

  return (
    <form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); check(password); }}>
      <div className="field-head">
        <label htmlFor="pw">Password</label>
        <span className="meta">{password.length} chars</span>
      </div>
      <div className="input">
        <input id="pw" type={visible ? "text" : "password"} value={password} onChange={(e) => update(e.target.value)} placeholder="Type a password" autoComplete="off" spellCheck={false} autoCapitalize="off" />
        {password && (
          <button type="button" className="icon-btn" aria-label="Clear" onClick={() => update("")}>
            <Icon name="x" />
          </button>
        )}
        <button type="button" className="icon-btn" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)}>
          <Icon name={visible ? "eyeOff" : "eye"} />
        </button>
      </div>
      <Samples items={PASSWORD_SAMPLES} disabled={!data} onPick={(s) => { setPassword(s); check(s); }} />
      <button type="submit" className="btn-primary" disabled={!data || !password}>
        Check password
        <Icon name="arrow" />
      </button>
      {result ? <PasswordVerdict result={result} meta={data!.meta} /> : <p className="hint">Checked on this device. Your password is never sent or saved</p>}
    </form>
  );
}

// The moment: show the actual Bloom filter probes, so the verdict is inspectable
function PasswordVerdict({ result, meta }: { result: PasswordResult; meta: BloomMeta }) {
  const firstEmpty = result.probes.findIndex((p) => !p.set);
  const breached = firstEmpty === -1;
  return (
    <div className="verdict" data-tone={breached ? "bad" : "good"} aria-live="polite">
      <p className="verdict-title">
        <Icon name={breached ? "alert" : "check"} />
        {breached ? "This password has been leaked" : "Not found in any leak we know of"}
      </p>
      <p className="verdict-text">
        {breached
          ? `It's one of ${nf.format(meta.count)} passwords from data breaches and cracking lists, so attackers try it first. Stop using it and change it wherever you do.`
          : `It isn't among the ${nf.format(meta.count)} known passwords we check. A long, unique password for each account is still your best protection.`}
      </p>
      <div className="probes" aria-label={`${result.probes.filter((p) => p.set).length} of ${meta.k} bits set`}>
        {result.probes.map((p, i) => (
          <span key={i} className="probe" data-set={p.set} data-key={i === firstEmpty} title={`bit ${nf.format(p.bit)}`} />
        ))}
      </div>
      <p className="digest">
        <span>Your password's fingerprint (SHA-256). The boxes above are the spots we looked up</span>
        <code>{result.digest.slice(0, 32).match(/.{8}/g)!.join(" ")}</code>
        <code>{result.digest.slice(32).match(/.{8}/g)!.join(" ")}</code>
      </p>
      {breached && <p className="meta">Small chance ({meta.falsePositiveRate * 100}%) this is a false alarm</p>}
    </div>
  );
}

function EmailPanel({ data }: { data: Datasets | null }) {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<EmailResult | null>(null);

  function check(value: string) {
    if (!data) return;
    const domain = parseEmail(value);
    if (!domain) return setResult({ kind: "invalid" });
    const match = findDisposable(domain, data.domains);
    setResult(match ? { kind: "disposable", match } : { kind: "ok", domain });
  }

  return (
    <form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); check(email); }}>
      <div className="field-head">
        <label htmlFor="em">Email address</label>
        <span className="meta">{data ? `${nf.format(data.domains.size)} throwaway services` : ""}</span>
      </div>
      <div className="input">
        <span className="input-icon"><Icon name="mail" /></span>
        <input id="em" type="text" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setResult(null); }} placeholder="name@example.com" autoComplete="off" spellCheck={false} autoCapitalize="off" />
        {email && (
          <button type="button" className="icon-btn" aria-label="Clear" onClick={() => { setEmail(""); setResult(null); }}>
            <Icon name="x" />
          </button>
        )}
      </div>
      <Samples items={EMAIL_SAMPLES} disabled={!data} onPick={(s) => { setEmail(s); check(s); }} />
      <button type="submit" className="btn-primary" disabled={!data || !email}>
        Check email
        <Icon name="arrow" />
      </button>
      {result ? (
        <div className="verdict" data-tone={{ invalid: "warn", disposable: "bad", ok: "good" }[result.kind]} aria-live="polite">
          <p className="verdict-title">
            <Icon name={result.kind === "ok" ? "check" : "alert"} />
            {{ invalid: "That doesn't look like an email address", disposable: "Throwaway email address", ok: "Looks like a regular email address" }[result.kind]}
          </p>
          <p className="verdict-text">
            {result.kind === "invalid" && "Check the spelling, for example name@example.com"}
            {result.kind === "disposable" && <><code>{result.match}</code> gives out temporary inboxes that disappear after a while</>}
            {result.kind === "ok" && <><code>{result.domain}</code> isn't on our list of throwaway email services</>}
          </p>
        </div>
      ) : (
        <p className="hint">Find out if an address comes from a throwaway email service. The list is updated weekly</p>
      )}
    </form>
  );
}

function DatasetPanel({ data }: { data: Datasets | null }) {
  if (!data) return <p className="hint">Getting ready</p>;
  const { meta } = data;
  const rows: [string, React.ReactNode][] = [
    ["Known passwords checked", nf.format(meta.count)],
    ["Spots looked up per password", meta.k],
    ["Chance of a false alarm", `${meta.falsePositiveRate * 100}%`],
    ["Download size", `${(data.bloom.length / 1024 / 1024).toFixed(1)} MB`],
    ["Password list updates", "Checked weekly"],
    ["Password list last changed", new Date(meta.updatedAt).toISOString().slice(0, 10)],
    ["Password sources", <span key="p" className="links">{meta.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>)}</span>],
    ["Throwaway email services", nf.format(data.domains.size)],
    ["Email list updates", "Weekly"],
    ["Email sources", <span key="e" className="links">{EMAIL_SOURCES.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>)}</span>],
    ["Data sent about you", "None"],
  ];
  return (
    <dl className="rows">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// Disabled until the lists load, otherwise a click fills the input but silently skips the check
function Samples({ items, disabled, onPick }: { items: string[]; disabled: boolean; onPick: (s: string) => void }) {
  return (
    <div className="samples">
      <span>Try</span>
      {items.map((s) => (
        <button key={s} type="button" className="chip" disabled={disabled} onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}
