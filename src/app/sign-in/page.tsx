import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { signIn } from "@/app/actions";
import { AppIcon } from "@/components/app-icon";

export const metadata: Metadata = { title: "Sign in" };

type SignInPageProps = { searchParams: Promise<{ error?: string }> };

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { error } = await searchParams;
  const demoMode = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return (
    <main className="sign-in-shell">
      <section className="sign-in-story" aria-labelledby="sign-in-heading">
        <Link className="brand brand--light" href="/">
          <span className="brand-mark" aria-hidden="true">C</span>
          <span>CampusSign</span>
        </Link>
        <div className="story-copy">
          <h1 id="sign-in-heading">One clear message.<br />Every right screen.</h1>
          <p>Turn an operational notice into concise, multilingual campus communication—then review every word before it goes live.</p>
        </div>
        <ol className="broadcast-route" aria-label="Product workflow">
          <li>
            <span className="route-node" aria-hidden="true" />
            <div><strong>Draft</strong><small>Shape the notice</small></div>
          </li>
          <li>
            <span className="route-node route-node--review" aria-hidden="true" />
            <div><strong>Human review</strong><small>Required gate</small></div>
          </li>
          <li>
            <span className="route-node route-node--screens" aria-hidden="true" />
            <div><strong>Campus screens</strong><small>Approved broadcast</small></div>
          </li>
        </ol>
      </section>

      <section className="sign-in-panel" aria-label="Sign in form">
        <div className="sign-in-card">
          
          <h2>Welcome back</h2>
          <p className="muted">{demoMode ? "Explore three campuses and six simulated screens. No account required." : "Use the account from your CampusSign invitation."}</p>
          <p className="approval-note"><AppIcon icon={CheckmarkCircle02Icon} size={16} /> Nothing publishes without approval.</p>

          {demoMode ? (
            <div className="notice notice--demo">
              <strong>Try publishing a notice</strong>
              <span>Open the Garden volunteers draft and publish it to the main entrance. Changes stay in this browser for one hour after your last edit.</span>
            </div>
          ) : null}

          {error ? <p className="form-error" role="alert">{error}</p> : null}

          <form action={signIn} className="auth-form">
            {!demoMode && <><label>
              Work email
              <input name="email" type="email" autoComplete="email" placeholder="you@school.edu" required={!demoMode} />
            </label>
            <label>
              Password
              <input name="password" type="password" autoComplete="current-password" placeholder="••••••••••••" required={!demoMode} />
            </label></>}
            <button className="button button--primary button--wide" type="submit">
              {demoMode ? "Enter demo workspace" : "Sign in"}
              <AppIcon icon={ArrowRight01Icon} size={16} />
            </button>
          </form>
          {!demoMode && <p className="form-footnote"><Link href="/forgot-password">Forgot your password?</Link></p>}
          {!demoMode && <p className="form-footnote">Access is invitation-only for this pilot.</p>}
        </div>
      </section>
    </main>
  );
}
