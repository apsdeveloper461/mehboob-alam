"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/app/admin/actions";

const field = "mt-1.5 w-full rounded-md border-2 border-transparent bg-white px-4 py-3 text-night focus:border-saffron focus:outline-none";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="mt-8 space-y-5">
      <label className="block font-semibold">
        Email
        <input type="email" name="email" autoComplete="username" required autoFocus aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "login-error" : undefined} className={field} />
      </label>
      <label className="block font-semibold">
        Password
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "login-error" : undefined}
          className={field}
        />
      </label>
      {state.error && (
        <p id="login-error" role="alert" className="font-semibold text-[#ffc6d0]">
          {state.error}
        </p>
      )}
      <button className="btn btn-light" disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </button>
    </form>
  );
}
