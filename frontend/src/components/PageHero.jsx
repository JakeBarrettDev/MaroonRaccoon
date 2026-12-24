import Image from "next/image";

// The top of an inner page: title on the left, Packet at his desk on the right.
// `ground` is the colour class of the section that follows, so the hill he sits
// on runs straight into it.
export default function PageHero({ title, subtitle, image, imageAlt = "", ground }) {
  return (
    <section className="page-hero">
      <div className="wrap page-hero-inner">
        <div className="page-hero-text">
          <h1>{title}</h1>
          {subtitle && <p className="lede">{subtitle}</p>}
        </div>
        {image && (
          <Image
            src={image}
            alt={imageAlt}
            width={1200}
            height={800}
            sizes="(max-width: 820px) 100vw, 720px"
            className="page-hero-art"
            priority
          />
        )}
      </div>
      <div className={`ground ${ground}`} aria-hidden="true" />
    </section>
  );
}
