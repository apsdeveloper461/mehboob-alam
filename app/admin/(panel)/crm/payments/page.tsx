import { redirect } from "next/navigation";

/** Payments became Invoices: old links and bookmarks land there. */
export default function PaymentsPage() {
  redirect("/admin/crm/invoices");
}
