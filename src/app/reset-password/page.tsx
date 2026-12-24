import type { Metadata } from "next";
import Link from "next/link";
import { SetPasswordForm } from "@/components/set-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ResetPasswordPage() {
  return <main className="sign-in-shell">
    <section className="sign-in-story" aria-labelledby="reset-heading">
      <Link className="brand brand--light" href="/"><span className="brand-mark" aria-hidden="true">C</span><span>CampusSign</span></Link>
      <div className="story-copy"><h1 id="reset-heading">Choose a new password.</h1><p>You will be signed in to Studio as soon as it is saved.</p></div>
    </section>
    <section className="sign-in-panel" aria-label="Reset password form"><div className="sign-in-card"><h2>New password</h2><p className="muted">Use at least 8 characters.</p><SetPasswordForm kind="reset" /><p className="form-footnote">Reset links are single-use and may expire. <Link href="/forgot-password">Request a new link</Link></p></div></section>
  </main>;
}
