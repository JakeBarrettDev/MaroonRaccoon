import Link from "next/link";
import Image from "next/image";
import PageHero from "@/components/PageHero";
import ClosingBand from "@/components/ClosingBand";
import { downloads } from "@/data/downloads";
import { projects, upcoming } from "@/data/projects";

export const metadata = {
  title: "Projects & Portfolio",
  description:
    "Websites and apps built by Maroon Raccoon, including the Swesso art discovery app and the Jeff Conners Art portfolio. See what's shipped and what's in the works.",
  alternates: { canonical: "/projects" },
};

const grounds = ["on-bone", "on-walnut"];

export default function ProjectsPage() {
  return (
    <main>
      <PageHero
        title="Projects"
        subtitle="Live work, start to finish: what each one is for, what I built, and how it runs."
        image="/PacketTyping.png"
        imageAlt="Packet typing on a laptop"
        ground={grounds[0]}
      />

      {projects.map((project, index) => {
        const ground = grounds[index % grounds.length];
        // The first one runs on from the hill Packet is sitting on.
        return (
          <article
            key={project.slug}
            id={project.slug}
            className={index === 0 ? `band ${ground}` : `band rise ${ground}`}
          >
            <div className="wrap case">
              <header className="case-head">
                <h2>{project.title}</h2>
                <p className="lede">{project.lede}</p>
              </header>

              <a href={project.url} target="_blank" rel="noopener noreferrer" className="shot">
                <Image
                  src={project.image}
                  alt={project.imageAlt}
                  width={project.width}
                  height={project.height}
                  sizes="(max-width: 1320px) 100vw, 1240px"
                />
              </a>

              <div className="case-body">
                <div className="case-story">
                  {project.body.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
                <div className="case-facts">
                  <dl>
                    {project.facts.map((fact) => (
                      <div key={fact.label} style={{ display: "contents" }}>
                        <dt>{fact.label}</dt>
                        <dd>{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <a href={project.url} target="_blank" rel="noopener noreferrer" className="cta-button">
                    Visit {project.url.replace("https://", "")}
                  </a>
                </div>
              </div>
            </div>
          </article>
        );
      })}

      <section className={`band rise ${grounds[projects.length % grounds.length]}`}>
        <div className="wrap split">
          <h2>Also from the den</h2>
          <div className="also-list">
            {downloads.map((d) => (
              <div key={d.slug}>
                <h3>
                  <Link href={`/downloads/${d.slug}`}>{d.title}</Link>
                </h3>
                <p>Free to download: {d.blurb}.</p>
              </div>
            ))}
            {upcoming.map((item) => (
              <div key={item.title}>
                <h3>{item.title}</h3>
                <p>In the works: {item.blurb}.</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ClosingBand title="You could be next on this list." />
    </main>
  );
}
