import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PlayerDisplay } from "@/components/player-display";
import { getPlaybackConfigForScreen } from "@/lib/active-campaign";

export const metadata: Metadata = { title: "Display preview" };

type PlayerPageProps = { params: Promise<{ screenId: string }> };

export default async function PlayerPage({ params }: PlayerPageProps) {
  const { screenId } = await params;
  const initialPayload = await getPlaybackConfigForScreen(screenId);
  if (!initialPayload) {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect("/pair");
    notFound();
  }
  return <PlayerDisplay initialPayload={initialPayload} screenId={screenId} />;
}
