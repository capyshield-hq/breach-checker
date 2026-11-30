"use client";

import { useEffect, useState } from "react";
import { DEFAULT_BASE, ENDPOINTS, EXAMPLES, LANGS, type ApiMode, type Lang } from "@/lib/api-examples";
import { Icon } from "./icons";

export function ApiTerminal({ mode }: { mode: ApiMode }) {
  const [lang, setLang] = useState<Lang>("curl");
  const [base, setBase] = useState(DEFAULT_BASE);
  const [copied, setCopied] = useState(false);

  // Use the address the page is actually served from (custom domain, local dev)
  useEffect(() => setBase(window.location.origin + (process.env.NEXT_PUBLIC_BASE_PATH ?? "")), []);

  const code = EXAMPLES[mode][lang](base);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the code stays selectable
    }
  }

  return (
    <section className="terminal" aria-label="Free API examples">
      <div className="terminal-head">
        <div className="terminal-tabs" role="tablist" aria-label="Language">
          {LANGS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={lang === id} onClick={() => setLang(id)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="terminal-copy" onClick={copy} aria-label="Copy code">
          <Icon name={copied ? "check" : "copy"} size={14} />
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="terminal-code">
        <code>
          {code.split("\n").map((line, i) => (
            <span key={i} className={/^\s*(#|\/\/)/.test(line) ? "comment" : undefined}>
              {line}
              {"\n"}
            </span>
          ))}
        </code>
      </pre>
      <div className="terminal-foot">
        <code>{ENDPOINTS[mode].path}</code>
        <p>{ENDPOINTS[mode].note}. Free, no key, CORS enabled</p>
      </div>
    </section>
  );
}
