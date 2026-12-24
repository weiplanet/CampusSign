import type { Metadata } from "next";
import Link from "next/link";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { SetPasswordForm } from "@/components/set-password-form";

export const metadata: Metadata = { title: "Accept invitation" };

export default function AcceptInvitePage() {
  return <main className="sign-in-shell">
    <section className="sign-in-story" aria-labelledby="invite-heading">
      <Link className="brand brand--light" href="/"><span className="brand-mark" aria-hidden="true">C</span><span>CampusSign</span></Link>
      <div className="story-copy"><h1 id="invite-heading">Join your campus communication team.</h1><p>Create your password, then review and prepare approved information for the screens you are responsible for.</p></div>
      <p className="approval-note approval-note--light"><AppIcon icon={CheckmarkCircle02Icon} size={16} /> Your access follows the role assigned by an administrator.</p>
    </section>
    <section className="sign-in-panel" aria-label="Accept invitation form"><div className="sign-in-card"><h2>Set your password</h2><p className="muted">Finish setting up your CampusSign account.</p><SetPasswordForm kind="invite" /><p className="form-footnote">Invitation links are single-use and may expire.</p></div></section>
  </main>;
}
