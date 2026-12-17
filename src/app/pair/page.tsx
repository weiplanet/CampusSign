import Link from "next/link";
import { PairDisplay } from "@/components/pair-display";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Pair a display", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function PairPage() {
  const client = await createSupabaseServerClient();
  const signedIn = client && (await client.auth.getClaims()).data?.claims;
  return <main className="pair-display">
    <span className="brand brand--light"><span className="brand-mark">C</span> CampusSign</span>
    {!client ? <><h1>Demo screens are simulated</h1><Link href="/studio/screens">Explore demo screens →</Link></> :
      signedIn ? <><h1>Use a signed-out display</h1><p>Open this page on your TV in a separate browser without a Studio account.</p>
        <Link href="/studio/screens">Manage screens →</Link></> : <PairDisplay />}
  </main>;
}
