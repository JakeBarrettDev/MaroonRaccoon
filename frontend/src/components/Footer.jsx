import Link from "next/link";
import { site } from "@/lib/site";

export default function Footer() {
  return (
    <footer className="site-footer rise on-night">
      <div className="wrap">
        <Link href="/" className="footer-mark">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing to optimise */}
          <img src="/brand/mark.svg" alt="Maroon Raccoon home" width={736} height={676} />
        </Link>

        <div className="footer-lines">
          <p className="wordmark">Maroon Raccoon</p>
          <nav className="footer-links" aria-label="Footer">
            <Link href="/services">Services</Link>
            <Link href="/projects">Projects</Link>
            <Link href="/downloads">Downloads</Link>
            <Link href="/#about">About</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <p className="footer-copy">
            © {new Date().getFullYear()} Maroon Raccoon. Hand-built websites, no templates.
          </p>
        </div>

        <div className="footer-links is-column">
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <a href={site.founder.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href={site.founder.github} target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </div>
    </footer>
  );
}
