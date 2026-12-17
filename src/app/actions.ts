"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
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

