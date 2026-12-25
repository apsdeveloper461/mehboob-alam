import type { Content } from "@/lib/content/schema";
import { ContactForm } from "./contact-form";
import { Heading } from "./heading";
import { TileWall } from "./tile-wall";

export function Contact({ profile, services, copy }: Pick<Content, "profile" | "services" | "copy">) {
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
            <ContactForm services={services.map((s) => s.title)} email={profile.email} thanks={copy.contactThanks} />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-12">
          <TileWall className="w-full max-w-md lg:max-w-xl lg:self-end" />
          <dl className="grid gap-6 text-lg sm:grid-cols-2" data-reveal>
            {ways.map((w) => (
              <div key={w.href}>
                <dt className="text-white/70">{w.label}</dt>
                <dd>
                  <a
                    className="underline-grow font-semibold break-words"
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
