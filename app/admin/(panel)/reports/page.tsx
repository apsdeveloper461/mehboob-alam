import { redirect } from "next/navigation";

/** Reports open on the Money report. */
export default function Reports() {
  redirect("/admin/reports/money");
}
