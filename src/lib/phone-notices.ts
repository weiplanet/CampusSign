import { supportedLanguages, type CampaignContent, type SupportedLanguageCode } from "./campaign-content.ts";

export type PhoneMedia = {
  /** The campaign title. Media has no other words to show. */
  title: string;
  kind: "image" | "video" | "document";
  /** Null for a PDF, which is shown as its pages. */
  url: string | null;
  /** Shown on the page. The full-size picture opens on tap. Null unless this is an image. */
  smallUrl: string | null;
  pages: { url: string; smallUrl: string; width: number; height: number }[];
};

export type PhoneNotice = {
  urgency: CampaignContent["urgency"];
  variants: { languageCode: SupportedLanguageCode; headline: string; body: string }[];
  media?: PhoneMedia | null;
};

export type PhonePage = {
  school: string;
  logo: string | null;
  defaultLanguageCode: SupportedLanguageCode;
  notices: PhoneNotice[];
};

/** The few words the page adds around the school's own copy. */
export const phoneWords: Record<SupportedLanguageCode, { empty: string; failed: string; important: string; emergency: string; pages: string }> = {
  en: { empty: "No notices right now.", failed: "Notices could not be loaded. Try again soon.", important: "Important", emergency: "Emergency", pages: "Show all pages" },
  fr: { empty: "Aucun avis pour le moment.", failed: "Impossible de charger les avis. Réessayez bientôt.", important: "Important", emergency: "Urgence", pages: "Afficher toutes les pages" },
  es: { empty: "No hay avisos por ahora.", failed: "No se pudieron cargar los avisos. Inténtalo de nuevo pronto.", important: "Importante", emergency: "Emergencia", pages: "Mostrar todas las páginas" },
  "zh-Hans": { empty: "目前没有通知。", failed: "无法加载通知，请稍后再试。", important: "重要", emergency: "紧急", pages: "显示所有页面" },
  "zh-Hant": { empty: "目前沒有通知。", failed: "無法載入通知，請稍後再試。", important: "重要", emergency: "緊急", pages: "顯示所有頁面" },
  pa: { empty: "ਇਸ ਵੇਲੇ ਕੋਈ ਸੂਚਨਾ ਨਹੀਂ ਹੈ।", failed: "ਸੂਚਨਾਵਾਂ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀਆਂ। ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ।", important: "ਮਹੱਤਵਪੂਰਨ", emergency: "ਐਮਰਜੈਂਸੀ", pages: "ਸਾਰੇ ਪੰਨੇ ਦਿਖਾਓ" },
  tl: { empty: "Walang abiso sa ngayon.", failed: "Hindi ma-load ang mga abiso. Subukan muli mamaya.", important: "Mahalaga", emergency: "Emerhensiya", pages: "Ipakita ang lahat ng pahina" },
  ar: { empty: "لا توجد إشعارات حاليًا.", failed: "تعذر تحميل الإشعارات. حاول مرة أخرى قريبًا.", important: "مهم", emergency: "طارئ", pages: "عرض كل الصفحات" },
  ko: { empty: "현재 공지가 없습니다.", failed: "공지를 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.", important: "중요", emergency: "긴급", pages: "모든 페이지 보기" },
  ja: { empty: "現在お知らせはありません。", failed: "お知らせを読み込めませんでした。しばらくしてからもう一度お試しください。", important: "重要", emergency: "緊急", pages: "すべてのページを表示" },
  vi: { empty: "Hiện không có thông báo nào.", failed: "Không thể tải thông báo. Vui lòng thử lại sau.", important: "Quan trọng", emergency: "Khẩn cấp", pages: "Hiển thị tất cả các trang" },
};

function supportedCode(tag: string): SupportedLanguageCode | null {
  const [language, ...rest] = tag.toLowerCase().split("-");
  if (language === "zh") return rest.some((part) => ["hant", "tw", "hk", "mo"].includes(part)) && !rest.includes("hans") ? "zh-Hant" : "zh-Hans";
  if (language === "fil") return "tl";
  return Object.hasOwn(supportedLanguages, language) ? language as SupportedLanguageCode : null;
}

/** Languages the phone asks for, best first, from its Accept-Language header. */
export function phoneLanguages(header: string | null): SupportedLanguageCode[] {
  const wanted = (header ?? "").slice(0, 500).split(",").map((entry) => {
    const [tag, ...parameters] = entry.trim().split(";");
    const quality = parameters.map((value) => value.trim()).find((value) => value.startsWith("q="));
    return { code: supportedCode(tag.trim()), quality: quality ? Number(quality.slice(2)) : 1 };
  }).filter((entry): entry is { code: SupportedLanguageCode; quality: number } => entry.code !== null && entry.quality > 0);
  wanted.sort((a, b) => b.quality - a.quality);
  // Someone who reads one Chinese script is better served by the other than by English.
  const codes = wanted.flatMap(({ code }) => code === "zh-Hans" ? [code, "zh-Hant" as const] : code === "zh-Hant" ? [code, "zh-Hans" as const] : [code]);
  return [...new Set(codes)];
}

export function phoneVariant(notice: PhoneNotice, languages: SupportedLanguageCode[], defaultLanguageCode: SupportedLanguageCode) {
  for (const code of [...languages, defaultLanguageCode, "en"]) {
    const match = notice.variants.find((variant) => variant.languageCode === code);
    if (match) return match;
  }
  return notice.variants[0];
}

export function validPhoneSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(value);
}

/** A starting point for the link name, such as "cedar-heights". */
export function suggestPhoneSlug(school: string) {
  const slug = school.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "");
  return slug.length >= 3 ? slug : "";
}
