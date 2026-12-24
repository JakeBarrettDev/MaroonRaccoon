import Link from "next/link";
import PageHero from "@/components/PageHero";

export default function NotFound() {
  return (
    <main>
      <PageHero
        title="This page got raided."
        subtitle="Packet rummaged through every bin on the server and came up empty. The page you're looking for moved or never existed."
        image="/PacketTyping.png"
        imageAlt="Packet the raccoon searching at his laptop"
        ground="on-maroon"
      />
      <section className="band on-maroon">
        <div className="wrap actions">
          <Link href="/" className="cta-button">
            Back to home
          </Link>
          <Link href="/contact" className="text-link">
            Report a broken link
          </Link>
        </div>
      </section>
    </main>
  );
}
