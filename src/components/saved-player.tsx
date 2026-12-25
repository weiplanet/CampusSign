"use client";

import { useEffect, useState } from "react";
import { PlayerDisplay } from "@/components/player-display";
import { resumePlayback, type ActivePlayerPayload } from "@/lib/playback";
import { readSavedPlayback } from "@/lib/saved-playback";

export function SavedPlayer() {
  const [payload, setPayload] = useState<ActivePlayerPayload | null>(null);

  useEffect(() => {
    readSavedPlayback().catch(() => null).then((saved) => {
      if (saved) setPayload(resumePlayback(saved, Date.now()));
      else window.location.replace("/pair");
    });
  }, []);

  return payload ? <PlayerDisplay initialPayload={payload} screenId={payload.screen.id} startOffline /> : <main className="player-shell" />;
}
