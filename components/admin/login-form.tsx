"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/app/admin/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="mt-8 space-y-5">
      {/* Gives password managers a name to save the password under. */}
      <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden />
      <label className="block font-semibold">
        Password
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          autoFocus
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "login-error" : undefined}
          className="mt-1.5 w-full rounded-md border-2 border-transparent bg-white px-4 py-3 text-ink focus:border-saffron focus:outline-none"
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
