import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Portfolio CMS", template: "%s | Portfolio CMS" },
  robots: { index: false, follow: false },
};

/** Checked on every visit. Otherwise a build made before the password was set would keep everyone out. */
export const dynamic = "force-dynamic";

/** The CMS stays light whatever theme the site is in. */
export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="light" className="min-h-dvh bg-glaze text-ink">
      {children}
    </div>
  );
}
