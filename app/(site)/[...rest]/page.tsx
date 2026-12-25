import { notFound } from "next/navigation";

/** Catches unknown addresses so the "not found" page keeps the site's header and footer. */
export default function Unknown() {
  notFound();
}
