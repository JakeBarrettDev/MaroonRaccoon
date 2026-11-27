import { SITE_URL } from "../lib/site";
import { downloads } from "../data/downloads";

const routes = [
  { path: "/", priority: 1 },
  { path: "/services", priority: 0.9 },
  { path: "/projects", priority: 0.8 },
  { path: "/downloads", priority: 0.6 },
  ...downloads.map((d) => ({ path: `/downloads/${d.slug}`, priority: 0.6 })),
  { path: "/contact", priority: 0.7 },
];

export default function sitemap() {
  return routes.map(({ path, priority }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "monthly",
    priority,
  }));
}
