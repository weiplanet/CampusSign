"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { validOrigin } from "@/lib/config-health";
import { demoCookie } from "@/lib/demo-session";
import { demoSettingsCookie, workspaceCookie } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const supabase = await createSupabaseServerClient();

  if (!supabase) redirect("/studio?demo=1");

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/sign-in?error=${encodeURIComponent(error.message)}`);

  redirect("/studio");
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) redirect("/forgot-password");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (!siteUrl || !validOrigin(siteUrl)) {
    console.error("Password reset needs a valid NEXT_PUBLIC_SITE_URL");
    redirect("/forgot-password?error=1");
  }

  // The cookie-based client ties a link to the browser that asked for it. This one
  // lets people ask on one device and open the email on another.
  const supabase = createClient(url, anonKey, { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false } });
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl}/reset-password` });
  if (error) {
    console.error("Password reset email failed", { code: error.code, status: error.status });
    // Only real accounts hit the per-address limit, so saying so would reveal them.
    if (error.status !== 429) redirect("/forgot-password?error=1");
  }
  redirect("/forgot-password?sent=1");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  const jar = await cookies();
  jar.delete(workspaceCookie);
  jar.delete(demoCookie);
  jar.delete(demoSettingsCookie);
  await supabase?.auth.signOut();
  redirect("/sign-in");
}

export async function resetDemo() {
  (await cookies()).delete(demoCookie);
  (await cookies()).delete(demoSettingsCookie);
  redirect("/studio");
}

