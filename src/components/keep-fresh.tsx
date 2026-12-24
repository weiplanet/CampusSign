"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const refreshEvery = 5 * 60_000;

/** Phones keep old tabs around, so reload the notices whenever someone comes back to one. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = setInterval(refresh, refreshEvery);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
