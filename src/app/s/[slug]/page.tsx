import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { KeepFresh } from "@/components/keep-fresh";
import { PhoneMediaNotice } from "@/components/phone-media-notice";
import { WorkspaceMark } from "@/components/workspace-mark";
import { languageDirection } from "@/lib/campaign-content";
import { phoneLanguages, phoneVariant, phoneWords } from "@/lib/phone-notices";
import { getPhonePage } from "@/lib/public-notices";

type PhonePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PhonePageProps): Promise<Metadata> {
  const { page } = await getPhonePage((await params).slug);
  const name = page?.school ?? "School notices";
  // The app title names the icon when someone adds the page to their home screen.
  return { title: { absolute: name }, description: null, appleWebApp: { title: name }, robots: { index: false, follow: false } };
}

export default async function SchoolNoticesPage({ params }: PhonePageProps) {
  const { page, failed } = await getPhonePage((await params).slug);
  const languages = phoneLanguages((await headers()).get("accept-language"));
  if (!page && !failed) notFound();
  const pageLanguage = languages[0] ?? page?.defaultLanguageCode ?? "en";

  return <main className="phone-page" lang={pageLanguage} dir={languageDirection(pageLanguage)}>
    <KeepFresh />
    {page ? <header className="phone-header"><WorkspaceMark name={page.school} logo={page.logo} /><h1 dir="auto">{page.school}</h1></header> : null}
    {failed ? <p className="phone-empty" role="alert">{phoneWords[pageLanguage].failed}</p> : null}
    {page && !page.notices.length ? <p className="phone-empty">{phoneWords[pageLanguage].empty}</p> : null}
    {page?.notices.map((notice, index) => {
      if (notice.media) return <PhoneMediaNotice key={index} media={notice.media} urgency={notice.urgency} words={phoneWords[pageLanguage]} />;
      const copy = phoneVariant(notice, languages, page.defaultLanguageCode);
      const words = phoneWords[copy.languageCode] ?? phoneWords.en;
      return <article key={index} className={`phone-notice phone-notice--${notice.urgency}`} lang={copy.languageCode} dir={languageDirection(copy.languageCode)}>
        {notice.urgency === "normal" || notice.urgency === "standby" ? null : <strong className="phone-notice-label">{words[notice.urgency]}</strong>}
        <h2>{copy.headline}</h2>
        <p>{copy.body}</p>
      </article>;
    })}
  </main>;
}
