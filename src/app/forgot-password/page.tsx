import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { requestPasswordReset } from "@/app/actions";
import { AppIcon } from "@/components/app-icon";

export const metadata: Metadata = { title: "Forgot password" };

type ForgotPasswordPageProps = { searchParams: Promise<{ sent?: string; error?: string }> };

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const { sent, error } = await searchParams;
  const demoMode = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return <main className="sign-in-shell">
    <section className="sign-in-story" aria-labelledby="forgot-heading">
      <Link className="brand brand--light" href="/"><span className="brand-mark" aria-hidden="true">C</span><span>CampusSign</span></Link>
      <div className="story-copy"><h1 id="forgot-heading">Get back to your screens.</h1><p>We will email you a link to choose a new password.</p></div>
    </section>
    <section className="sign-in-panel" aria-label="Forgot password form"><div className="sign-in-card">
      <h2>Forgot password</h2>
      {demoMode ? <p className="muted">The demo workspace has no accounts or passwords.</p> : sent ? <p className="muted" role="status">If that address has an account, a reset link is on its way. Check your spam folder. If nothing arrives, wait a minute and try again.</p> : <>
        <p className="muted">Enter the email address you sign in with.</p>
        {error ? <p className="form-error" role="alert">The reset email could not be sent. Try again, or ask your administrator.</p> : null}
        <form action={requestPasswordReset} className="auth-form">
          <label>Work email<input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@school.edu" required /></label>
          <button className="button button--primary button--wide" type="submit">Email me a link<AppIcon icon={ArrowRight01Icon} size={16} /></button>
        </form>
      </>}
      <p className="form-footnote"><Link href="/sign-in">Back to sign in</Link></p>
    </div></section>
  </main>;
}
