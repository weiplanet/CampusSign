"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const copy = {
  invite: {
    demo: "This invitation link cannot be completed in the demo workspace.",
    invalid: "This invitation link is invalid or has expired. Ask an administrator for a new invitation.",
    submit: "Join workspace",
  },
  reset: {
    demo: "Passwords cannot be reset in the demo workspace.",
    invalid: "This reset link is invalid or has expired. Request a new one.",
    submit: "Save password",
  },
};

/** For display only, until setPassword has Supabase verify the token. */
function tokenEmail(token: string | null) {
  try {
    const payload = atob((token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"));
    const { email } = JSON.parse(new TextDecoder().decode(Uint8Array.from(payload, (char) => char.charCodeAt(0))));
    return typeof email === "string" && email ? email : null;
  } catch {
    return null;
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export function SetPasswordForm({ kind }: { kind: keyof typeof copy }) {
  const router = useRouter();
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Emailed links carry their one-time session after the #, which never reaches the server.
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => null);
  const link = new URLSearchParams(hash?.slice(1));
  const accessToken = link.get("access_token");
  const refreshToken = link.get("refresh_token");
  // Shown so nobody sets a password on someone else's account by following a forwarded link.
  const email = tokenEmail(accessToken);
  const ready = Boolean(supabase && email && refreshToken);
  const linkError = !supabase ? copy[kind].demo : hash !== null && !ready ? copy[kind].invalid : "";

  async function setPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !accessToken || !refreshToken) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("passwordConfirmation") ?? "");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    if (password !== confirmation) return setError("The passwords do not match.");

    setSaving(true);
    setError("");
    // Always use the link's account, even if someone else is signed in on this browser.
    // Verify the token whose email is shown first. Given a forged or expired one, setSession
    // would fall back to the refresh token, which could belong to another account.
    const { error: tokenError } = await supabase.auth.getUser(accessToken);
    const { error: sessionError } = tokenError ? { error: tokenError } : await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (sessionError) {
      setError(copy[kind].invalid);
      setSaving(false);
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      const fixable = updateError.code === "weak_password" || updateError.code === "same_password";
      setError(fixable ? updateError.message : "Your password could not be saved. Try again.");
      setSaving(false);
      return;
    }
    router.replace("/studio");
    router.refresh();
  }

  return <form className="auth-form" onSubmit={setPassword}>
    {ready ? <p className="muted wrap-anywhere">Setting the password for <strong>{email}</strong>. If this is not your account, close this page.</p> : null}
    <label>New password<input name="password" type="password" minLength={8} maxLength={72} autoComplete="new-password" required disabled={!ready || saving} placeholder="At least 8 characters" /></label>
    <label>Confirm password<input name="passwordConfirmation" type="password" minLength={8} maxLength={72} autoComplete="new-password" required disabled={!ready || saving} placeholder="Repeat your password" /></label>
    {error || linkError ? <p className="form-error" role="alert">{error || linkError}</p> : null}
    <button className="button button--primary button--wide" type="submit" disabled={!ready || saving}>{saving ? "Saving…" : copy[kind].submit}<AppIcon icon={ArrowRight01Icon} size={16} /></button>
  </form>;
}
