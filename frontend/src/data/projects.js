// Client and personal work, shown on the home page and on /projects.
// To add one: add an object here and put its screenshot in public/projects/.

export const projects = [
  {
    slug: "swesso",
    title: "Swesso",
    url: "https://swesso.com",
    image: "/projects/swesso.jpg",
    width: 1440,
    height: 875,
    imageAlt: "The Swesso homepage: a dark museum painting behind the Swesso wordmark and a how-it-works panel",
    short: "An art discovery app that teaches you about art, and about your own taste along the way.",
    lede: "An art discovery app that teaches you about art, and about your own taste along the way. Built for anyone who has ever left a museum wanting more.",
    body: [
      "Swesso turns open-access museum collections into something you can swipe through: right if a work speaks to you, left if it doesn't. Love enough of one artist's work and you meet them properly, with a note on what caught your eye.",
      "Over time it learns what you're drawn to, so the next museum visit starts with a sense of what you're looking for. It's free, ad-free, and you can start looking without an account.",
    ],
    facts: [
      { label: "Type", value: "Full-stack web app" },
      { label: "Built with", value: "React, Spring Boot, PostgreSQL, Redis, Docker" },
      { label: "Status", value: "Live" },
    ],
  },
  {
    slug: "jeff-conners",
    title: "Jeff Conners Art",
    url: "https://jeffconners.com",
    image: "/projects/jeffconners.jpg",
    width: 1440,
    height: 1000,
    imageAlt: "The Jeff Conners Art homepage: a full-bleed painting of a rainy city at night under the headline The city in rain",
    short: "The online gallery of Kansas City artist Jeff Conners.",
    lede: "The online gallery of Kansas City artist Jeff Conners, showcasing his original work.",
    body: [
      "The paintings do the talking: full-bleed hero artwork, a gallery that filters by category, and a lightbox for looking closely.",
      "It's a static site, so it loads fast and costs next to nothing to host. Every update deploys automatically, with no server for anyone to maintain.",
    ],
    facts: [
      { label: "Type", value: "Portfolio website" },
      { label: "Built with", value: "Astro, TypeScript, Cloudflare Pages" },
      { label: "Status", value: "Live" },
    ],
  },
];

// Not built yet, so it gets a line instead of a case study.
export const upcoming = [
  { title: "Tetrad", blurb: "a site for a construction and fiber optic company" },
];
