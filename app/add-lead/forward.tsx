"use client";

import { useEffect, useState } from "react";

const FIELDS = ["name", "business", "link"] as const;

export function Forward() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const given = new URLSearchParams(window.location.hash.slice(1));
    const out = new URLSearchParams();
    for (const field of FIELDS) {
      const value = given.get(field)?.trim().slice(0, field === "link" ? 500 : 200);
      if (value && (field !== "link" || /^https?:\/\//i.test(value))) out.set(field, value);
    }
    if (!out.size) {
      setFailed(true);
      return;
    }
    window.location.replace(`/admin/crm/leads/new?${out.toString()}`);
  }, []);
  return <p className="text-lg">{failed ? "Nothing to add. Use the Add to CRM button on a profile or website." : "Opening the CRM"}</p>;
}
