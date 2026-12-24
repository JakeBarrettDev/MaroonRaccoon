import "./globals.css";
import { Mona_Sans } from "next/font/google";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import StructuredData from "../components/StructuredData";
import { SITE_URL, site } from "../lib/site";

// One family, two widths: wide and heavy for headings (like the lettering under
// the logo), normal width for everything else.
const mona = Mona_Sans({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-mona",
  display: "swap",
});

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Maroon Raccoon — Hand-built websites & web apps",
    template: "%s | Maroon Raccoon",
  },
  description: site.description,
  openGraph: {
    type: "website",
    siteName: site.name,
    images: [{ url: "/brand/logo-1024.png", width: 1024, height: 1024, alt: "Maroon Raccoon logo" }],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={mona.variable}>
      <body>
        <StructuredData />
        <Navbar />
        {children}
        <Footer />
      </body>
    </html>
  );
}
