import type { Content } from "@/lib/content/schema";
import { ContactForm } from "./contact-form";
import { TileWall } from "./tile-wall";

export function Contact({ profile, services, copy }: Pick<Content, "profile" | "services" | "copy">) {
  return (
    <section id="contact" className="relative overflow-hidden bg-night text-white">
      <div className="shell grid gap-x-16 gap-y-12 py-20 md:py-28 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <h2 className="display text-5xl md:text-7xl">{copy.contactHeading}</h2>
          {profile.available && profile.availability && <p className="mt-5 text-xl text-white/85">{profile.availability}.</p>}
          <div className="mt-10">
            <ContactForm services={services.map((s) => s.title)} email={profile.email} thanks={copy.contactThanks} />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-12">
          <TileWall className="w-full max-w-md lg:max-w-xl lg:self-end" />
          <dl className="grid gap-6 text-lg sm:grid-cols-2">
            {profile.email && (
              <div>
                <dt className="text-white/70">Email</dt>
                <dd>
                  <a className="link font-semibold" href={`mailto:${profile.email}`}>
                    {profile.email}
                  </a>
                </dd>
              </div>
            )}
            {profile.phone && (
              <div>
                <dt className="text-white/70">Phone</dt>
                <dd>
                  <a className="link font-semibold" href={`tel:${profile.phone.replace(/[^+\d]/g, "")}`}>
                    {profile.phone}
                  </a>
                </dd>
              </div>
            )}
            {profile.socials.map((s) => (
              <div key={s.url}>
                <dt className="text-white/70">{s.label}</dt>
                <dd>
                  <a className="link font-semibold break-words" href={s.url} target="_blank" rel="me noopener">
                    {s.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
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
