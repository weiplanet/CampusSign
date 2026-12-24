import assert from "node:assert/strict";
import test from "node:test";
import { supportedLanguages } from "../src/lib/campaign-content.ts";
import { phoneLanguages, phoneVariant, phoneWords, suggestPhoneSlug, validPhoneSlug, type PhoneNotice } from "../src/lib/phone-notices.ts";
import { parseNewScreenInput } from "../src/lib/new-screen.ts";

const notice = (...codes: PhoneNotice["variants"][number]["languageCode"][]): PhoneNotice => ({
  urgency: "normal", variants: codes.map((languageCode) => ({ languageCode, headline: languageCode, body: "" })),
});

test("a phone's language settings are read best first", () => {
  assert.deepEqual(phoneLanguages("fr-CA,fr;q=0.9,en-US;q=0.8"), ["fr", "en"]);
  assert.deepEqual(phoneLanguages("en;q=0.5, vi"), ["vi", "en"]);
  assert.deepEqual(phoneLanguages("zh-TW,en;q=0.5"), ["zh-Hant", "zh-Hans", "en"]);
  assert.deepEqual(phoneLanguages("zh-Hans-HK"), ["zh-Hans", "zh-Hant"]);
  assert.deepEqual(phoneLanguages("fil-PH"), ["tl"]);
  assert.deepEqual(phoneLanguages("de, *;q=0.5, fr;q=0, constructor, en;q=nonsense"), []);
  assert.deepEqual(phoneLanguages(null), []);
});

test("students see their language, then the school's, then English", () => {
  const shown = (n: PhoneNotice, header: string, fallback: "en" | "fr" = "fr") => phoneVariant(n, phoneLanguages(header), fallback).languageCode;
  assert.equal(shown(notice("en", "fr", "zh-Hans"), "zh-HK"), "zh-Hans");
  assert.equal(shown(notice("en", "fr"), "ko"), "fr");
  assert.equal(shown(notice("ar", "en"), "ko"), "en");
  assert.equal(shown(notice("ar"), "ko"), "ar");
});

test("the page has its own words in every supported language", () => {
  assert.deepEqual(Object.keys(phoneWords).sort(), Object.keys(supportedLanguages).sort());
});

test("suggested link names are valid, or left for the person to type", () => {
  assert.equal(suggestPhoneSlug("École du Lac"), "ecole-du-lac");
  for (const name of ["Cedar Heights School!", "x".repeat(39) + " y"]) assert.ok(validPhoneSlug(suggestPhoneSlug(name)), name);
  for (const name of ["学校", "A", "--"]) assert.equal(suggestPhoneSlug(name), "");
});

test("a phone screen needs a usable link name, and a TV never gets one", () => {
  const screen = { name: "Student phones", campus: "Cedar Heights", location: "Phone page", orientation: "portrait", tags: ["Phones"] };
  assert.equal(parseNewScreenInput({ ...screen, phoneSlug: "cedar-heights-2" }).data?.phone_slug, "cedar-heights-2");
  for (const phoneSlug of ["", "ab", "-school", "Cedar", "a/b", "a".repeat(41), null]) {
    assert.match(parseNewScreenInput({ ...screen, phoneSlug }).error ?? "", /link name/);
  }
  assert.ok(!("phone_slug" in (parseNewScreenInput(screen).data ?? {})));
});
