import Link from "next/link";
import PacketHero from "./PacketHero";

// The logo at the size of the page: a moon, a maroon hill, and a raccoon.
export default function HomeHero() {
  return (
    <section className="hero">
      <div className="wrap hero-inner">
        <div className="hero-text">
          <h1>Hand-built websites with actual bite.</h1>
          <p className="lede">
            Custom websites for small businesses and creatives. Live in 3
            weeks, from $500, and you own everything.
          </p>
          <div className="actions">
            <Link href="/contact" className="cta-button">
              Get a quote
            </Link>
            <Link href="/projects" className="text-link">
              See my work
            </Link>
          </div>
        </div>
        <PacketHero />
      </div>
      <div className="ground on-maroon" aria-hidden="true" />
    </section>
  );
}
