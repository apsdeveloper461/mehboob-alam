import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { StarMark } from "@/components/site/star-mark";
import { isAdmin, passwordIsSet } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="grid min-h-dvh place-items-center bg-night p-5 text-white">
      <div className="w-full max-w-md">
        <StarMark className="size-12 text-saffron" />
        <h1 className="display mt-6 text-5xl">Portfolio CMS</h1>
        {passwordIsSet() ? (
          <LoginForm />
        ) : (
          <div className="mt-6 space-y-3 text-lg">
            <p>No sign-in has been set up yet. In the project folder, run:</p>
            <p>
              <code className="block bg-white/10 px-4 py-3">npm run admin:password</code>
            </p>
            <p>It asks for your email and a password, and saves them for this computer and the live site.</p>
          </div>
        )}
      </div>
    </main>
  );
}
