"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/services", label: "Services" },
  { href: "/projects", label: "Projects" },
  { href: "/downloads", label: "Downloads" },
  { href: "/#about", label: "About" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="site-header on-walnut">
      <div className="wrap">
        <Link href="/" className="brand" onClick={close}>
          <span className="brand-mark">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing to optimise */}
            <img src="/brand/mark.svg" alt="" width={736} height={676} />
          </span>
          <span className="wordmark">Maroon Raccoon</span>
        </Link>

        <button
          type="button"
          className="menu-button"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Menu"}
        </button>

        <nav id="site-nav" className={open ? "site-nav is-open" : "site-nav"} aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={close}
              aria-current={pathname.startsWith(link.href) ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
          <Link href="/contact" className="cta-button" onClick={close}>
            Get a quote
          </Link>
        </nav>
      </div>
    </header>
  );
}
