import { redirect } from "next/navigation";
import { cancelSecondStep } from "@/app/admin/actions";
import { TwoStepForm } from "@/components/admin/two-step-form";
import { StarMark } from "@/components/site/star-mark";
import { hasPending, isAdmin } from "@/lib/auth";

export const metadata = { title: "Two-step sign-in" };

/** Reached only with a correct password; the short-lived token from that step expires after five minutes. */
export default async function VerifyPage() {
  if (await isAdmin()) redirect("/admin");
  if (!(await hasPending())) redirect("/admin/login");
  return (
    <main className="grid min-h-dvh place-items-center bg-night p-5 text-white">
      <div className="w-full max-w-md">
        <StarMark className="size-12 text-saffron" />
        <h1 className="display mt-6 text-5xl">One more step</h1>
        <p className="mt-4 text-lg text-white/80">Open your authenticator app and type the 6-digit code for Portfolio CMS.</p>
        <TwoStepForm />
        <form action={cancelSecondStep} className="mt-8">
          <button type="submit" className="text-base text-white/70 underline underline-offset-4 hover:text-white">
            Start again with your password
          </button>
        </form>
      </div>
    </main>
  );
}
