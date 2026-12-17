"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function AcceptInviteForm() {
  const router = useRouter();
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(() => supabase ? "" : "This invitation link cannot be completed in the demo workspace.");

  useEffect(() => {
    let active = true;
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) setError("This invitation link is invalid or has expired. Ask an administrator for a new invitation.");
      setReady(Boolean(data.session));
    });
    return () => { active = false; };
  }, [supabase]);

  async function setPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("passwordConfirmation") ?? "");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    if (password !== confirmation) return setError("The passwords do not match.");

    setSaving(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError("Your password could not be saved. Request a new invitation and try again.");
      setSaving(false);
      return;
    }
    router.replace("/studio");
    router.refresh();
  }

  return <form className="auth-form" onSubmit={setPassword}>
    <label>New password<input name="password" type="password" minLength={8} maxLength={72} autoComplete="new-password" required disabled={!ready || saving} placeholder="At least 8 characters" /></label>
    <label>Confirm password<input name="passwordConfirmation" type="password" minLength={8} maxLength={72} autoComplete="new-password" required disabled={!ready || saving} placeholder="Repeat your password" /></label>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    <button className="button button--primary button--wide" type="submit" disabled={!ready || saving}>{saving ? "Saving…" : "Join workspace"}<AppIcon icon={ArrowRight01Icon} size={16} /></button>
  </form>;
}
