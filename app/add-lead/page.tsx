import { Forward } from "./forward";

export const metadata = { title: "Add to CRM", robots: { index: false, follow: false } };

/**
 * Where the "Add to CRM" bookmark lands. The admin sign-in cookie is only sent
 * on visits that start on this site, so this page passes the details on to the
 * admin form from here. The details travel after the #, which never reaches a server.
 */
export default function AddLeadPage() {
  return (
    <main className="shell py-20">
      <Forward />
    </main>
  );
}
