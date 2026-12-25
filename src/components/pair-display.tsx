"use client";

import { useEffect, useState } from "react";
import { forgetPlayback, readSavedPlayback, savedPlayerPath } from "@/lib/saved-playback";

export function PairDisplay() {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("Requesting a pairing code…");
  const [retry, setRetry] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function check(start: boolean) {
      try {
        const response = await fetch("/api/pair", {
          method: start ? "POST" : "GET", headers: { "x-campussign-pair": "1" },
          cache: "no-store", signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        // The site is up but cannot check the pairing, so keep playing what was saved.
        if (response.status >= 500 && await readSavedPlayback().catch(() => null)) {
          window.location.replace(savedPlayerPath);
          return;
        }
        if (!response.ok) {
          setCode("");
          setMessage(result.error ?? "Pairing unavailable.");
          setRetry(true);
          return;
        }
        if (result.screenId) {
          window.location.replace(`/player/${encodeURIComponent(result.screenId)}`);
          return;
        }
        await forgetPlayback();
        setCode(result.code);
        setMessage("Codes expire after five minutes. This display will start automatically.");
        timer = setTimeout(() => check(false), 3000);
      } catch {
        if (controller.signal.aborted) return;
        setCode("");
        setMessage("Connection interrupted. Retrying…");
        timer = setTimeout(() => check(start), 5000);
      }
    }
    void check(true);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  return <>
    <h1>Pair this display</h1>
    {code && <>
      <p>In Studio, open Screens, choose your screen and enter this code under Pair display.</p>
      <strong className="pair-code">{code.slice(0, 3)} {code.slice(3)}</strong>
    </>}
    <p role="status">{message}</p>
    {retry && <button className="button button--secondary" onClick={() => window.location.reload()}>Get a new code</button>}
  </>;
}
