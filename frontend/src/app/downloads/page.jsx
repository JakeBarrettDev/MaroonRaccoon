import Link from "next/link";
import Image from "next/image";
import PageHero from "@/components/PageHero";
import ClawdStage from "@/components/ClawdStage";
import { downloads } from "@/data/downloads";

export const metadata = {
  title: "Downloads",
  description:
    "Free things made by Maroon Raccoon, to download and run on your own computer. No charge and no sign-up.",
  alternates: { canonical: "/downloads" },
};

function FeatureImage({ feature }) {
  return (
    <Image
      src={feature.src}
      alt={feature.alt}
      width={feature.width}
      height={feature.height}
      sizes="(max-width: 900px) 100vw, 460px"
    />
  );
}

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
          // Wide screens: picture beside the text. Phones: one card, picture on top.
          <article key={d.slug} className="download-feature">
            {d.feature && (
              <div className="download-feature-art">
                {d.feature.animated ? (
                  <ClawdStage fallback={<FeatureImage feature={d.feature} />} />
                ) : (
                  <div className="clawd-stage-plate">
                    <FeatureImage feature={d.feature} />
                  </div>
                )}
              </div>
            )}
            <div className="download-feature-body">
              <span className="download-status">{d.status}</span>
              <h2 className="download-card-title">{d.title}</h2>
              <p className="download-feature-summary">{d.summary}</p>
              <p className="download-meta">
                {d.platforms} · {d.price} · {d.license}
              </p>
              <p className="download-disclaimer">{d.disclaimer}</p>
              <Link href={`/downloads/${d.slug}`} className="cta-button">
                Details and download
              </Link>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
