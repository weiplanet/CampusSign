import type { Metadata } from "next";
import { SavedPlayer } from "@/components/saved-player";

export const metadata: Metadata = { title: "Display", robots: { index: false } };

/** Opened by public/player-sw.js when a paired TV starts without a connection. */
export default function SavedPlayerPage() {
  return <SavedPlayer />;
}
