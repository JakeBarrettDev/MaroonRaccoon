import Image from "next/image";
import { site } from "@/lib/site";

export default function AboutSection() {
  return (
    <section className="band rise on-bone" id="about">
      <div className="wrap about">
        <Image
          src="/jake.jpg"
          alt={`${site.founder.name}, founder of Maroon Raccoon`}
          width={800}
          height={800}
          sizes="(max-width: 760px) 260px, 480px"
        />
        <div className="about-text">
          <h2>Hi, I’m Jake.</h2>
          <p className="lede">
            I build clean, modern websites for people who want a strong online
            presence without the confusion, unnecessary costs, or technical
            runaround that often comes with web development.
          </p>
          <p>
            I focus on clear communication, transparent pricing, and custom
            solutions that fit your needs, not templates or one-size-fits-all
            approaches. My goal is simple: make the process straightforward and
            deliver something you’re proud to share.
          </p>
          <p>
            <a className="text-link" href={site.founder.linkedin} target="_blank" rel="noopener noreferrer">
              {site.founder.name} on LinkedIn
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
