import Link from "next/link";
import HomeHero from "../components/HomeHero";
import RecentWork from "../components/RecentWork";
import HowItWorks from "../components/HowItWorks";
import AboutSection from "../components/AboutSection";
import ClosingBand from "../components/ClosingBand";

export const metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <main>
      <HomeHero />
      <section className="band on-maroon">
        <div className="wrap promise">
          <p className="statement">
            Most sites go live in about two weeks. There are no required monthly
            fees, and the code, the domain and the accounts are all yours.
          </p>
          <Link href="/services" className="text-link">
            Services and prices
          </Link>
        </div>
      </section>
      <RecentWork />
      <HowItWorks />
      <AboutSection />
      <ClosingBand />
    </main>
  );
}
