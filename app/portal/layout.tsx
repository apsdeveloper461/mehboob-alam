import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Your dashboard", template: "%s | Mehboob Alam" },
  robots: { index: false, follow: false },
};

/** Who is signed in is checked on every visit, and each page gets its own script nonce. */
export const dynamic = "force-dynamic";

/** Partners, the team and clients sign in here. It keeps the light look of the admin, whatever theme the site is in. */
export default function PortalRoot({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="light" className="min-h-dvh bg-glaze text-ink">
      {children}
    </div>
  );
}
