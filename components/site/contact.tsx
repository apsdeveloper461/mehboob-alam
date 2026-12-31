import type { Content } from "@/lib/content/schema";
import { packagesOf } from "@/lib/offer";
import { ContactForm } from "./contact-form";
import { Heading } from "./heading";
import { TileWall } from "./tile-wall";

export function Contact({ profile, services, copy, offer }: Pick<Content, "profile" | "services" | "copy" | "offer">) {
  const ways = [
    profile.email && { label: "Email", text: profile.email, href: `mailto:${profile.email}` },
    profile.phone && { label: "Phone", text: profile.phone, href: `tel:${profile.phone.replace(/[^+\d]/g, "")}` },
    ...profile.socials.map((s) => ({ label: s.label, text: s.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), href: s.url })),
  ].filter((w) => w !== "");
  return (
    <section id="contact" aria-label="Contact" className="relative overflow-hidden bg-night text-white">
      <div className="shell grid gap-x-16 gap-y-12 py-20 md:py-28 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <Heading className="display text-5xl md:text-7xl">{copy.contactHeading}</Heading>
          {profile.available && profile.availability && (
            <p className="mt-6 flex items-center gap-3 text-xl text-white/85" data-reveal>
              <span className="live-dot" aria-hidden="true" />
              {profile.availability}
            </p>
          )}
          <div className="mt-10" data-reveal>
            <ContactForm services={services.map((s) => s.title)} packages={[offer.productPlan.name, ...packagesOf(offer).map((p) => p.name), offer.carePlan.name, offer.monthlyDeveloper.name]} email={profile.email} thanks={copy.contactThanks} />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-12">
          <TileWall className="order-last w-full max-w-72 self-center sm:max-w-sm lg:order-first lg:max-w-xl lg:self-end" />
          <dl className="grid gap-6 text-lg min-[26rem]:grid-cols-2 [&>div]:min-w-0" data-reveal>
            {ways.map((w) => (
              <div key={w.href}>
                <dt className="text-white/70">{w.label}</dt>
                <dd>
                  <a
                    className="underline-grow inline-block max-w-full py-1 font-semibold [overflow-wrap:anywhere]"
                    href={w.href}
                    {...(w.href.startsWith("http") && { target: "_blank", rel: "me noopener" })}
                  >
                    {w.text}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
