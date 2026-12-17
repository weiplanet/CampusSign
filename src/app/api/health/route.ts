import { checkDeployment } from "@/lib/config-health";

export const dynamic = "force-dynamic";

export function GET() {
  const { errors, demo } = checkDeployment({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publicKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    site: process.env.NEXT_PUBLIC_SITE_URL,
    serverKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  const ok = !errors.length;
  return Response.json({ ok, mode: demo ? "demo" : "connected" }, {
    status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" },
  });
}
