import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CampusSign — every screen in school, saying the same thing",
  description:
    "Write a notice once, have it approved, and put it on every screen in the building in every language the school speaks.",
};

// The front door, not a sales page: it says what the product does, shows the three
// screens it is made of, and ends on the one action a visitor can take.
export default function Home() {
  const demo = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const action = demo ? "Explore live demo" : "Open the Studio";
  return (
    <div className="site">
      <header className="site-nav">
        <div className="site-nav-inner">
          <Link href="/" className="brand">
            <span className="brand-mark">C</span>
            CampusSign
          </Link>
          <nav className="site-nav-links">
            <Link href="/studio">Studio</Link>
            <Link href="/studio/screens">Screens</Link>
            <Link href="/studio/library">Library</Link>
          </nav>
          <div className="site-nav-actions">
            {demo ? <a href="https://github.com/weiplanet/CampusSign" className="site-nav-quiet">GitHub</a> : <Link href="/sign-in" className="site-nav-quiet">Sign in</Link>}
            <Link href="/studio" className="button button--primary">{action}</Link>
          </div>
        </div>
      </header>

      <section className="site-hero">
        <div className="site-hero-copy">
          <h1>Every screen in school, saying the same thing.</h1>
          <p>
            Write a notice once. Send it for approval. It reaches every hallway display, in
            every language the school speaks, at the minute it is meant to.
          </p>
          <div className="site-hero-actions">
            <Link href="/studio" className="button button--primary">{action}</Link>
            {demo ? <a href="https://github.com/weiplanet/CampusSign" className="site-link-arrow">View on GitHub →</a> : <Link href="/studio/screens" className="site-link-arrow">See the screen wall →</Link>}
          </div>
        </div>
      </section>

      <div className="site-frame-band">
        <div className="site-frame">
          <div className="site-frame-bar">
            <i /><i /><i />
            <span>Studio — Today</span>
          </div>
          <div className="site-frame-body">
            <p className="eyebrow eyebrow--light">On air now</p>
            <h2>Three notices are playing on eleven screens.</h2>
            <ul className="site-frame-list">
              <li>
                <strong>Winter concert — tickets at the office</strong>
                <small>All hallway screens · English, French, 中文</small>
              </li>
              <li>
                <strong>Bus 12 is running late</strong>
                <small>Main entrance · until 16:30</small>
              </li>
              <li className="is-priority">
                <strong>Fire drill at 10:15</strong>
                <small>Every screen · priority notice</small>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <section className="site-band site-band--slate">
        <div className="site-band-inner">
          <div className="site-band-copy">
            <p className="eyebrow">The composer</p>
            <h2>Write it once. It arrives in three languages.</h2>
            <p className="site-lead">
              Type the notice in plain words, pick how long it should run, and the composer
              drafts the other languages for a person to check before anything goes out.
            </p>
            <Link href="/studio/campaigns/new" className="site-link-arrow">Draft a notice →</Link>
          </div>
          <div className="site-sheet">
            <p className="eyebrow">Notice</p>
            <h3>Winter concert — tickets at the office</h3>
            <div className="site-sheet-rows">
              <div><span>EN</span><p>Tickets for the winter concert are on sale at the office until Friday.</p></div>
              <div><span>FR</span><p>Les billets du concert d&apos;hiver sont en vente au secrétariat.</p></div>
              <div><span>中文</span><p>冬季音乐会门票现于办公室发售，截至本周五。</p></div>
            </div>
          </div>
        </div>
      </section>

      <section className="site-band site-band--navy">
        <div className="site-band-inner">
          <div className="site-band-copy">
            <p className="eyebrow eyebrow--light">The wall</p>
            <h2>Know what every display is showing.</h2>
            <p className="site-lead site-lead--dark">
              One page for the whole building: what is on each screen, when it last checked
              in, and which ones have gone quiet.
            </p>
            <Link href="/studio/screens" className="site-link-accent">Open the screen wall →</Link>
          </div>
          <div className="site-wall">
            {[
              { name: "Main entrance", state: "Winter concert", live: true },
              { name: "Cafeteria", state: "Lunch menu", live: true },
              { name: "Gym corridor", state: "Fire drill at 10:15", live: true },
              { name: "Library", state: "Offline since 09:40", live: false },
            ].map((screen) => (
              <article key={screen.name} className={screen.live ? "site-wall-tile" : "site-wall-tile is-offline"}>
                <strong>{screen.name}</strong>
                <small>{screen.state}</small>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="site-band site-band--plain">
        <div className="site-band-inner site-band-inner--stack">
          <p className="eyebrow">Built for a school day</p>
          <div className="site-stats">
            <div>
              <strong>10:15</strong>
              <p>A priority notice takes over every screen the moment it is approved, and
              hands them back when it expires.</p>
            </div>
            <div>
              <strong>3 languages</strong>
              <p>Each screen cycles the languages its corridor actually reads, drafted
              together and approved together.</p>
            </div>
            <div>
              <strong>Every 30s</strong>
              <p>Players check in on their own, so a dark screen shows up on the wall
              before anyone reports it.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="site-closer">
        <p className="eyebrow eyebrow--light">Nothing to install</p>
        <h2>
          The screens are already on the wall. <span>Today, give them something to say.</span>
        </h2>
        <Link href="/studio" className="site-button-closer">{action} →</Link>
      </section>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="brand brand--light">
            <span className="brand-mark">C</span>
            CampusSign
          </div>
          <div className="site-footer-columns">
            <div>
              <h3>Studio</h3>
              <Link href="/studio">Today</Link>
              <Link href="/studio/campaigns">Notices</Link>
              <Link href="/studio/library">Library</Link>
            </div>
            <div>
              <h3>Screens</h3>
              <Link href="/studio/screens">Screen wall</Link>
              <Link href="/studio/users">People</Link>
            </div>
            <div>
              <h3>Account</h3>
              <Link href="/sign-in">Sign in</Link>
              <Link href="/accept-invite">Accept an invite</Link>
            </div>
          </div>
        </div>
        <div className="site-footer-legal">
          <span className="site-status-chip"><i />All screens reporting</span>
          <small>CampusSign — internal digital signage for schools.</small>
        </div>
      </footer>
    </div>
  );
}
