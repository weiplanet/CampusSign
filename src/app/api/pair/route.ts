import { randomBytes, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { deviceCookie, deviceHash, digest } from "@/lib/player-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

function failure(error: string, status = 503) {
  return NextResponse.json({ error }, { status, headers });
}

async function challenge(create: boolean) {
  const client = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!client || !admin) return failure("Device pairing is not configured.");
  const { data } = await client.auth.getClaims();
  if (data?.claims) return failure("Open this address in a signed-out browser on the display.", 403);

  const hash = await deviceHash();
  if (hash) {
    const current = await admin.rpc("device_status", { device_hash: hash });
    if (current.error) return failure("Could not check the device. Check the pairing migration and server credentials.");
    if (current.data) return NextResponse.json(current.data, { headers });
  }
  if (!create) return failure("This code is no longer valid.", 410);

  const token = randomBytes(32).toString("hex");
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await admin.rpc("device_status", {
      device_hash: digest(token), new_code: String(randomInt(1000000)).padStart(6, "0"),
    });
    if (result.error?.code === "23505") continue;
    if (result.error) return failure("Pairing is unavailable. Check the server setup.");
    if (result.data?.busy) break;
    const response = NextResponse.json(result.data, { headers });
    response.cookies.set(deviceCookie, token, {
      httpOnly: true, sameSite: "strict", path: "/", maxAge: 365 * 86400,
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  }
  return failure("Too many pending connections. Try again in five minutes.", 429);
}

export async function POST(request: Request) {
  if (request.headers.get("x-campussign-pair") !== "1") return failure("Invalid pairing request.", 403);
  return challenge(true);
}

export async function GET() {
  return challenge(false);
}
