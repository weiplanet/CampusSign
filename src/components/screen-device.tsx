"use client";

import { useState, useTransition } from "react";
import { manageDevice } from "@/app/studio/screens/device-actions";

export function ScreenDevice({ screenId, deviceId, pairedAt }: { screenId: string; deviceId?: string; pairedAt?: string }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const url = `${process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? ""}/pair`;

  function submit(form: FormData) {
    setError("");
    start(async () => {
      try {
        const message = await manageDevice(screenId, deviceId ? { disconnectId: deviceId } : { code: String(form.get("code")) });
        if (message) setError(message);
      } catch {
        setError("Could not reach Studio. Refresh to check the device status.");
      }
    });
  }

  return <section className="screen-device panel" id="device">
    <div>
      <h2>{deviceId ? "Display paired" : "Pair display"}</h2>
      {deviceId ? <p>{confirm ? "This device will stop playing on its next online check. Pair again to reconnect." :
        `Paired ${pairedAt?.slice(0, 10)} UTC. Disconnect this browser before pairing a replacement.`}</p> :
        <p>Open <strong>{url}</strong> on the TV in a signed-out browser. Enter the six-digit code shown there.</p>}
    </div>
    <form onSubmit={(event) => { event.preventDefault(); submit(new FormData(event.currentTarget)); }}>
      {deviceId ? confirm ? <>
        <button type="button" className="text-button" onClick={() => setConfirm(false)} disabled={pending}>Cancel</button>
        <button className="button button--primary" disabled={pending}>{pending ? "Disconnecting…" : "Confirm disconnect"}</button>
      </> : <button type="button" className="button button--secondary" onClick={() => setConfirm(true)}>Disconnect display</button> :
        <>
          <input aria-label="Pairing code" name="code" inputMode="numeric" autoComplete="off" placeholder="000 000" maxLength={7} required disabled={pending} />
          <button className="button button--primary" disabled={pending}>{pending ? "Pairing…" : "Pair display"}</button>
        </>}
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
