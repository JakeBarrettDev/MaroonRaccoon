import PageHero from "@/components/PageHero";
import ClosingBand from "@/components/ClosingBand";

export const metadata = {
  title: "Web Design & Development Services",
  description:
    "Custom small business websites, high-converting landing pages and website refreshes from Maroon Raccoon. Hand-built, mobile-first, SEO-ready, with transparent pricing.",
  alternates: { canonical: "/services" },
};

const services = [
  {
    title: "Small business website",
    description: "A modern multi-page site that looks great on mobile and is easy to maintain.",
    price: "$1,000",
    wasPrice: "$1,250",
    timeline: "Launch pricing. Live in 2–3 weeks.",
    features: ["Home, services and contact pages", "Mobile-first and fast loading", "SEO optimized", "Easy to update"],
  },
  {
    title: "Landing page",
    description: "One focused page built to convert visitors into calls, bookings, or messages.",
    price: "$500",
    timeline: "Live in 1–2 weeks.",
    features: ["One clear ask and a contact form", "Perfect for ads or promos", "Conversion-focused design", "A/B testing ready"],
  },
  {
    title: "Fixes and refresh",
    description: "Clean up an existing site: mobile issues, layout problems, speed, and polish.",
    price: "Quoted up front",
    timeline: "Fixed price before work starts.",
    features: ["Quick turnaround", "Prioritized improvements", "Performance boost", "Mobile optimization"],
  },
  {
    title: "Support, if you want it",
    description: "Someone to call after launch: small updates and maintenance, handled for you.",
    price: "$75 a month",
    timeline: "Optional. No long-term contract, cancel anytime.",
    features: ["Small updates included", "Bigger changes quoted first"],
  },
];

const faqs = [
  {
    q: "Who owns the website?",
    a: "You do: the domain, the site, and every third-party account it uses. You're never locked into me or a long-term contract.",
  },
  {
    q: "Are there monthly fees?",
    a: "No required ones. Sites are built to run on modern, low-cost hosting, so most clients only pay for their domain (about $10–20 a year). Ongoing support is optional at $75/month.",
  },
  {
    q: "How long does it take?",
    a: "Most sites go live in about two weeks, and within three. The biggest factor is how quickly content and feedback come in.",
  },
  {
    q: "Can I update the site myself?",
    a: "Yes. Add a content management system (from $150) and you can edit text and images without touching code. Or send changes my way on the support plan.",
  },
  {
    q: "What isn't included in the starter package?",
    a: "Online stores, payment processing, and complex web apps. Add-ons cover most of it: e-commerce from $200, social feeds and event calendars from $100 each. Anything else is quoted before work begins.",
  },
  {
    q: "What if I need changes after launch?",
    a: "Small updates are covered by the support plan. Bigger changes are quoted up front, so you always know the cost before any work starts.",
  },
];

export default function ServicesPage() {
  return (
    <main>
      <PageHero
        title="Services and prices"
        subtitle="No templates. Just easy-to-maintain, fully custom websites tailored to your needs."
        image="/services/PacketConsultant_Transparent.png"
        imageAlt="Packet at his desk, explaining what a website needs"
        ground="on-bone"
      />

      <section className="band on-bone" aria-label="Prices">
        <div className="wrap">
          {services.map((service) => (
            <article key={service.title} className="price-row">
              <div>
                <h2>{service.title}</h2>
                <p>{service.description}</p>
              </div>
              <ul className="plain-list">
                {service.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <div>
                <p className="price">
                  {service.wasPrice && <s>{service.wasPrice}</s>}
                  {service.price}
                </p>
                <p>{service.timeline}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="band rise on-walnut" aria-labelledby="faq-heading">
        <div className="wrap split">
          <h2 id="faq-heading">Common questions</h2>
          <div>
            {faqs.map((item) => (
              <details key={item.q} className="faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <ClosingBand>
        <a
          href="/services/MaroonRaccoon-Web-Services-Guide.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="text-link"
        >
          Read the full services guide (PDF)
        </a>
      </ClosingBand>
    </main>
  );
}
