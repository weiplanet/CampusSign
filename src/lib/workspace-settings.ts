import { supportedLanguages, type SupportedLanguageCode } from "./campaign-content.ts";

export type WorkspaceSettings = {
  name: string;
  timezone: string;
  defaultLanguageCode: SupportedLanguageCode;
  logo: string | null;
};

export function workspaceInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
}

export function validTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.length > 80 || !/^[A-Za-z][\w+./-]*$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function validLogo(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && value.length <= 32768 &&
    /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]{11,}={0,2}$/.test(value));
}

export function validateSettings(input: WorkspaceSettings) {
  if (typeof input?.name !== "string" || input.name.trim().length < 2 || input.name.trim().length > 120) {
    return "Enter an organization name between 2 and 120 characters.";
  }
  if (!validTimeZone(input.timezone)) return "Choose a valid timezone.";
  if (typeof input.defaultLanguageCode !== "string" || !Object.hasOwn(supportedLanguages, input.defaultLanguageCode)) {
    return "Choose a supported language.";
  }
  if (!validLogo(input.logo)) return "Choose a different logo.";
  return null;
}
