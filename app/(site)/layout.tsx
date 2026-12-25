import Link from "next/link";
import { Contact } from "@/components/site/contact";
import { Effects } from "@/components/site/effects";
import { JsonLd } from "@/components/site/json-ld";
import { Nav } from "@/components/site/nav";
import { getContent } from "@/lib/content";
import { absolute, SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { copy, profile, seo, services, skills, experience } = await getContent();
  const job = experience.find((e) => e.type === "work" && !e.end);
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
              address: profile.location ? { "@type": "PostalAddress", addressLocality: profile.location } : undefined,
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
      <Effects />
      <div data-fx>
        <Nav name={profile.name} />
        <main id="main">{children}</main>
        <Contact profile={profile} services={services} copy={copy} />
        <footer className="overflow-hidden bg-night text-white">
          <div className="shell border-t border-white/20 pt-8">
            <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-2 text-white/85">
              <Link className="underline-grow" href="/">
                Home
              </Link>
              <Link className="underline-grow" href="/work">
                All work
              </Link>
              {profile.cv && (
                <a className="underline-grow" href={profile.cv}>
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
    </>
  );
}
