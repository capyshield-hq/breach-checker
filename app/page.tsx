import meta from "@/public/data/bloom-meta.json";
import { Checker } from "./checker";
import { Icon, Mark } from "./icons";
import { ThemeSwitch } from "./theme-switch";

const REPO = "capyshield-hq/breach-checker";
const nf = new Intl.NumberFormat("en-US");

export default function Home() {
  return (
    <div className="page">
      <div className="backdrop" aria-hidden="true" />

      <header className="topbar">
        <a href={`https://github.com/${REPO}`} target="_blank" rel="noopener noreferrer" className="brand" title="Source code on GitHub">
          <Mark size={32} />
          <span className="brand-text">
            Breach Checker
            <small>by CapyShield</small>
          </span>
        </a>
        <div className="topbar-actions">
          <ThemeSwitch />
          <a href={`https://github.com/${REPO}`} target="_blank" rel="noopener noreferrer" className="btn-ghost">
            <Icon name="github" />
            <span className="hide-sm">GitHub</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://img.shields.io/github/stars/${REPO}?style=flat-square&label=&color=2e7d55`} alt="stars" height={20} className="stars" />
          </a>
        </div>
      </header>

      <main>
        <section className="hero">
          <a href={`https://github.com/${REPO}`} target="_blank" rel="noopener noreferrer" className="brand hero-brand" title="Source code on GitHub">
            <Mark size={44} />
            <span className="brand-text">
              Breach Checker
              <small>by CapyShield</small>
            </span>
          </a>
          <h1>Has your password leaked?</h1>
          <p className="lede">
            See if your password is among {nf.format(meta.count)} exposed in past data breaches.
            It&apos;s checked on your device and never sent anywhere.
          </p>
          <ul className="facts">
            <li><Icon name="check" size={14} />Never sent online</li>
            <li><Icon name="check" size={14} />Never saved</li>
            <li><Icon name="check" size={14} />Free and open source</li>
            <li><Icon name="check" size={14} />Free API, no key needed</li>
          </ul>
        </section>

        <Checker />

        <footer className="footer">
          <p>
            © {new Date().getFullYear()} Breach Checker by{" "}
            <a href="https://capyshield.com" target="_blank" rel="noopener noreferrer">CapyShield HQ</a>
            {" · "}MIT licensed · Hosted on GitHub Pages
          </p>
          <a href={`https://github.com/${REPO}`} target="_blank" rel="noopener noreferrer" className="source-link">
            <Icon name="github" size={14} />
            View source code on GitHub
          </a>
        </footer>
      </main>
    </div>
  );
}
