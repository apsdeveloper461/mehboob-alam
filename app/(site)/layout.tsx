import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/site/contact";
import { Curtain } from "@/components/site/curtain";
import { Effects } from "@/components/site/effects";
import { JsonLd } from "@/components/site/json-ld";
import { Nav } from "@/components/site/nav";
import { getContent } from "@/lib/content";
import { absolute, SITE_URL } from "@/lib/site";

export const revalidate = 3600;

/** Shared by every public page. Lets search results show large pictures and full descriptions. */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getContent();
  return {
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    ...(seo.googleCode && { verification: { google: seo.googleCode } }),
  };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { copy, offer, profile, seo, services, skills, experience } = await getContent();
  const job = experience.find((e) => e.type === "work" && !e.end);
  const [city, ...rest] = profile.location.split(",").map((part) => part.trim());
  const country = rest.at(-1);
  const schools = experience.filter((e) => e.type === "education");
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Person",
              "@id": `${SITE_URL}/#person`,
              name: profile.name,
              ...(profile.nameUrdu && { alternateName: profile.nameUrdu }),
              url: SITE_URL,
              image: profile.photo ? absolute(profile.photo) : undefined,
              jobTitle: profile.role,
              description: seo.description,
              email: profile.email ? `mailto:${profile.email}` : undefined,
              telephone: profile.phone || undefined,
              address: city ? { "@type": "PostalAddress", addressLocality: city, ...(country && { addressCountry: country }) } : undefined,
              hasOccupation: { "@type": "Occupation", name: profile.role, skills: Object.values(skills).flat().join(", ") },
              sameAs: profile.socials.map((s) => s.url),
              knowsAbout: Object.values(skills).flat(),
              worksFor: job && { "@type": "Organization", name: job.org },
              alumniOf: schools.map((s) => ({ "@type": "EducationalOrganization", name: s.org })),
              makesOffer: services.map((s) => ({
                "@type": "Offer",
                itemOffered: { "@type": "Service", name: s.title, description: s.body },
              })),
            },
            {
              "@type": "WebSite",
              "@id": `${SITE_URL}/#website`,
              url: SITE_URL,
              name: profile.name,
              description: seo.description,
              inLanguage: "en",
              publisher: { "@id": `${SITE_URL}/#person` },
            },
          ],
        }}
      />
      <Curtain />
      <Effects />
      <div data-fx>
        <Nav name={profile.name} />
        <main id="main">{children}</main>
        <Contact profile={profile} services={services} copy={copy} offer={offer} />
        <footer className="overflow-hidden bg-night text-white">
          <div className="shell border-t border-white/20 pt-8">
            <nav aria-label="Footer" className="relative z-10 flex flex-wrap items-center gap-x-7 gap-y-1 text-white/85">
              <Link className="underline-grow py-2" href="/">
                Home
              </Link>
              <Link className="underline-grow py-2" href="/work">
                All work
              </Link>
              <Link className="underline-grow py-2" href="/hire">
                Prices and packages
              </Link>
              {profile.cv && (
                <a className="underline-grow py-2" href={profile.cv}>
                  Download CV
                </a>
              )}
              <span className="sm:ml-auto">
                &copy; {new Date().getFullYear()} {profile.name}
              </span>
            </nav>
            {profile.nameUrdu && (
              <p lang="ur" dir="rtl" className="name-in urdu-name font-urdu">
                {profile.nameUrdu}
              </p>
            )}
          </div>
        </footer>
      </div>
      {/* Here rather than in the root layout, so work in the CMS never counts as a visit. */}
      <Analytics />
    </>
  );
}
