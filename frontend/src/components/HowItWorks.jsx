import Image from "next/image";

const steps = [
  {
    title: "Quick call",
    text: "We talk through your goals, your audience, and what you need the site to do.",
    img: "/how-it-works/step1.png",
    alt: "Packet planning a project",
  },
  {
    title: "Quote and timeline",
    text: "You get a clear price and a realistic timeline. No surprises.",
    img: "/how-it-works/step2.png",
    alt: "Packet holding a quote and a calendar",
  },
  {
    title: "Design and feedback",
    text: "I build the first version fast, then we refine it with your feedback.",
    img: "/how-it-works/step3.png",
    alt: "Packet reviewing a design",
  },
  {
    title: "Launch and handoff",
    text: "I put your new website live, make sure it works on phones, and show you what's next.",
    img: "/how-it-works/step4.png",
    alt: "Packet pressing the launch button",
  },
];

export default function HowItWorks() {
  return (
    <section className="band rise on-walnut" id="how-it-works">
      <div className="wrap">
        <div className="band-head">
          <h2>How it works</h2>
        </div>
        <ol className="steps">
          {steps.map((step, index) => (
            <li key={step.title} className="step">
              <Image
                src={step.img}
                alt={step.alt}
                width={600}
                height={400}
                sizes="(max-width: 960px) 40vw, 320px"
              />
              <div className="step-ring" aria-hidden="true" />
              <div className="step-text">
                <h3>
                  {index + 1}. {step.title}
                </h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
