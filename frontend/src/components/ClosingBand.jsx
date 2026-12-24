import Link from "next/link";

// The ask at the end of a page, on the maroon ring just above the footer.
export default function ClosingBand({ title = "Tell me what you need built.", children }) {
  return (
    <section className="band rise on-maroon">
      <div className="wrap closing">
        <h2>{title}</h2>
        <p className="lede">
          I usually reply within a day. You get a fixed price and a timeline
          before any work starts.
        </p>
        <div className="actions">
          <Link href="/contact" className="cta-button">
            Get a quote
          </Link>
          {children}
        </div>
      </div>
    </section>
  );
}
