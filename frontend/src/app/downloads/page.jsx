import Link from "next/link";
import PageHero from "@/components/PageHero";
import { downloads } from "@/data/downloads";

export const metadata = {
  title: "Downloads",
  description:
    "Free things made by Maroon Raccoon, to download and run on your own computer. No charge and no sign-up.",
  alternates: { canonical: "/downloads" },
};

export default function DownloadsPage() {
  return (
    <main style={{ padding: "2rem" }}>
      <PageHero
        eyebrow="Free downloads"
        title="Downloads"
        subtitle="Small things I made for myself and now give away. Free, no sign-up."
        primaryCtaLabel="Tell me what breaks"
        primaryCtaHref="/contact"
      />

      <div className="downloads-list">
        {downloads.map((d) => (
          <article key={d.slug} className="card card-hover download-card">
            <span className="download-status">{d.status}</span>
            <h2 className="download-card-title">{d.title}</h2>
            <p>{d.summary}</p>
            <p className="download-meta">
              {d.platforms} · {d.price} · {d.license}
            </p>
            <p className="download-disclaimer">{d.disclaimer}</p>
            <Link href={`/downloads/${d.slug}`} className="cta-button">
              Details and download
            </Link>
          </article>
        ))}
      </div>
    </main>
  );
}
