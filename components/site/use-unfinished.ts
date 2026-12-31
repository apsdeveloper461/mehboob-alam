"use client";

import { useEffect, type RefObject } from "react";

const FIELDS = ["name", "email", "phone", "service", "message", "url", "business", "website"] as const;
const validEmail = (v: string) => /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]{2,}$/.test(v);
const validPhone = (v: string) => v.replace(/[^\d+]/g, "").length >= 7;

/**
 * When the visitor leaves the page (closes the tab, goes elsewhere or hides it) with an email or
 * phone typed into the form inside `wrapper` but not sent, posts what they typed once, so the
 * lead isn't lost. A form that was sent is gone from the page by then, so nothing goes out.
 */
export function useUnfinished(form: "contact form" | "website check", wrapper: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let last = "";
    const send = () => {
      const el = wrapper.current?.querySelector("form");
      if (!el || !navigator.sendBeacon) return;
      const data = new FormData(el);
      const values = Object.fromEntries(FIELDS.map((f) => [f, String(data.get(f) ?? "").trim()]));
      if (!validEmail(values.email) && !validPhone(values.phone)) return;
      const key = `${values.email}|${values.phone}`;
      if (key === last) return;
      last = key;
      navigator.sendBeacon("/hooks/unfinished", new Blob([JSON.stringify({ form, ...values })], { type: "application/json" }));
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") send();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", send);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", send);
    };
  }, [form, wrapper]);
}
