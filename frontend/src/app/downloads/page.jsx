import Link from "next/link";
import Image from "next/image";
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
    <main className="wrap">
      <header className="download-header">
        <h1>Downloads</h1>
        <p className="lede">
          Small things I made for myself and now give away. Free, no sign-up.
          If one breaks, <Link href="/contact">tell me what happened</Link>.
        </p>
      </header>

      <div className="downloads-list">
        {downloads.map((d) => (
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
              <h2>{d.title}</h2>
              <p className="lede">{d.summary}</p>
              <p className="download-meta">
                {d.status}. {d.platforms}. {d.price}. {d.license}.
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
