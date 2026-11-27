import Link from "next/link";
import PageHero from "@/components/PageHero";
import { downloads } from "@/data/downloads";

export const metadata = {
  title: "Downloads | Maroon Raccoon",
  description: "Free things I have made, to download and run on your own computer.",
};

export default function DownloadsPage() {
  return (
    <main style={{ padding: "2rem" }}>
      <div style={{ textAlign: "center", marginBottom: "3rem" }}>
        <PageHero
          title="Downloads"
          subtitle="Small things I made for myself and now give away. Free, no sign-up."
          primaryCtaLabel="Tell me what breaks"
          primaryCtaHref="/contact"
        />
      </div>

      <div className="projects-grid">
        {downloads.map((d) => (
          <div key={d.slug} className="project-card download-card">
            <div className="project-status-badge">{d.status}</div>
            <h3 className="project-title">{d.title}</h3>
            <p className="project-description">{d.summary}</p>
            <p className="download-meta">
              {d.platforms} · {d.price} · {d.license}
            </p>
            <p className="download-disclaimer">{d.disclaimer}</p>
            <Link href={`/downloads/${d.slug}`} className="cta-button download-card-button">
              Details and download
            </Link>
          </div>
        ))}
      </div>
    </main>
  );
}
