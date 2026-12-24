import Image from "next/image";
import Link from "next/link";
import { projects } from "@/data/projects";

export default function RecentWork() {
  return (
    <section className="band rise on-bone">
      <div className="wrap">
        <div className="band-head">
          <h2>Built here, live now</h2>
        </div>
        <div className="work-grid">
          {projects.map((project, index) => (
            <article key={project.slug} className="work-item">
              <Link href={`/projects#${project.slug}`} className="shot" tabIndex={-1} aria-hidden="true">
                <Image
                  src={project.image}
                  alt=""
                  width={project.width}
                  height={project.height}
                  sizes={index === 0 ? "(max-width: 760px) 100vw, 740px" : "(max-width: 760px) 100vw, 520px"}
                />
              </Link>
              <div className="work-text">
                <h3>
                  <Link href={`/projects#${project.slug}`}>{project.title}</Link>
                </h3>
                <p>{project.short}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
