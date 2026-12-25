import { NextResponse } from "next/server";
import { deleteDemoTemplate, saveDemoTemplate } from "@/lib/demo-session";
import { parseNoticeTemplate } from "@/lib/notice-templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type TemplateRequest = { tenantId?: unknown; templateId?: unknown; template?: unknown };

const duplicateName = "A template with that name already exists. Choose a different name.";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as TemplateRequest | null;
  let template: ReturnType<typeof parseNoticeTemplate>;
  try {
    template = parseNoticeTemplate(body?.template);
  } catch {
    return NextResponse.json({ error: "Give the template a name, and fill in the headline and screen copy for every language." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return await saveDemoTemplate(template) ?? NextResponse.json({ error: duplicateName }, { status: 409 });
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return NextResponse.json({ error: "Sign in to save a template." }, { status: 401 });
  if (typeof body?.tenantId !== "string") return NextResponse.json({ error: "A tenant is required." }, { status: 400 });

  const { data, error } = await supabase.from("notice_templates").insert({
    tenant_id: body.tenantId, name: template.name, urgency: template.urgency,
    display_duration_seconds: template.displayDurationSeconds, copy_blocks: template.copyBlocks,
  }).select("id").single();
  if (error?.code === "23505") return NextResponse.json({ error: duplicateName }, { status: 409 });
  if (error?.code === "42501") return NextResponse.json({ error: "Your role cannot save templates." }, { status: 403 });
  if (error) {
    console.error("Template could not be saved", { code: error.code, message: error.message });
    return NextResponse.json({ error: error.code === "PGRST205" ? "Apply the notice templates migration in Supabase before saving templates." : "The template could not be saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ templateId: data.id }, { status: 201 });
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null) as TemplateRequest | null;
  if (typeof body?.tenantId !== "string" || typeof body.templateId !== "string") return NextResponse.json({ error: "A tenant and template are required." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return deleteDemoTemplate(body.templateId);
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return NextResponse.json({ error: "Sign in to delete a template." }, { status: 401 });

  const { data, error } = await supabase.from("notice_templates").delete().eq("tenant_id", body.tenantId).eq("id", body.templateId).select("id").maybeSingle();
  if (error) {
    console.error("Template could not be deleted", { code: error.code, message: error.message });
    return NextResponse.json({ error: "The template could not be deleted. Try again." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Only owners and admins can delete templates, or this one is already gone." }, { status: 404 });
  return NextResponse.json({ templateId: data.id });
}
