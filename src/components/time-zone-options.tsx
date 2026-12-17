"use client";

// A datalist rather than a select: there are hundreds of IANA zones, and the
// server validates whatever is typed, so suggestions beat an exhaustive menu.
const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

export function TimeZoneOptions() {
  if (zones.length === 0) return null;
  return (
    <datalist id="screen-timezone-options">
      {zones.map((zone) => <option key={zone} value={zone} />)}
    </datalist>
  );
}
