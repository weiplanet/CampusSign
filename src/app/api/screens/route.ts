import { NextResponse } from "next/server";
import { parseNewScreenInput } from "@/lib/new-screen";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type CreateScreenRequest = { tenantId?: unknown } & Record<string, unknown>;
type UpdateScreenRequest = { screenId?: unknown; tenantId?: unknown } & Record<string, unknown>;

async function getScreenManager(supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, tenantId: string) {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return { error: "Sign in to manage screens.", status: 401 } as const;

  const { data: membership, error: membershipError } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (membershipError) return { error: "Screen permissions could not be checked.", status: 500 } as const;
  if (membership?.role !== "owner" && membership?.role !== "admin") {
    return { error: "Only owners and admins can manage screens.", status: 403 } as const;
  }

  return null;
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Screen creation requires Supabase configuration." }, { status: 503 });

  const body = await request.json().catch(() => null) as CreateScreenRequest | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const parsed = parseNewScreenInput(body);
  if (!tenantId) return NextResponse.json({ error: "A tenant is required." }, { status: 400 });
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const permissionError = await getScreenManager(supabase, tenantId);
  if (permissionError) return NextResponse.json({ error: permissionError.error }, { status: permissionError.status });

  const { data: screen, error } = await supabase
    .from("screens")
    .insert({ tenant_id: tenantId, ...parsed.data })
    .select("id,name")
    .single();

  if (error?.code === "23505") return NextResponse.json({ error: "That link name is already used. Choose a different one." }, { status: 409 });
  if (error) {
    console.error("Screen creation failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: error.code === "PGRST204" ? "Apply the phone notices migration in Supabase before adding student phones." : "The screen could not be added. Check the details and try again." }, { status: 500 });
  }

  return NextResponse.json({ screen }, { status: 201 });
}

export async function PATCH(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Screen updates require Supabase configuration." }, { status: 503 });

  const body = await request.json().catch(() => null) as UpdateScreenRequest | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const screenId = typeof body?.screenId === "string" ? body.screenId : "";
  const parsed = parseNewScreenInput(body);
  if (!tenantId || !screenId) return NextResponse.json({ error: "A tenant and screen are required." }, { status: 400 });
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const permissionError = await getScreenManager(supabase, tenantId);
  if (permissionError) return NextResponse.json({ error: permissionError.error }, { status: permissionError.status });

  const { data: screen, error } = await supabase
    .from("screens")
    .update(parsed.data)
    .eq("tenant_id", tenantId)
    .eq("id", screenId)
    .select("id,name")
    .maybeSingle();

  if (error) {
    console.error("Screen update failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: "The screen could not be updated. Check the details and try again." }, { status: 500 });
  }
  if (!screen) return NextResponse.json({ error: "The screen could not be found." }, { status: 404 });

  return NextResponse.json({ screen });
}

export async function DELETE(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Removing screens requires Supabase configuration." }, { status: 503 });

  const body = await request.json().catch(() => null) as UpdateScreenRequest | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const screenId = typeof body?.screenId === "string" ? body.screenId : "";
  if (!tenantId || !screenId) return NextResponse.json({ error: "A tenant and screen are required." }, { status: 400 });

  const permissionError = await getScreenManager(supabase, tenantId);
  if (permissionError) return NextResponse.json({ error: permissionError.error }, { status: permissionError.status });

  // The paired device, playlist and campaign targets cascade. Campaigns stay.
  const { data: screen, error } = await supabase
    .from("screens")
    .delete()
    .eq("tenant_id", tenantId)
    .eq("id", screenId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Screen removal failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: "The screen could not be removed. Try again." }, { status: 500 });
  }
  if (!screen) return NextResponse.json({ error: "The screen could not be found." }, { status: 404 });

  return NextResponse.json({ screen });
}
