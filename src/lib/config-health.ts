type Deployment = {
  url?: string;
  publicKey?: string;
  serverKey?: string;
  site?: string;
};

export function validOrigin(value: string) {
  try {
    const url = new URL(value);
    return url.origin === value.replace(/\/$/, "") &&
      (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)));
  } catch {
    return false;
  }
}

function keyRole(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return "anon";
  if (/^sb_secret_[\w-]+$/.test(key)) return "service_role";
  try {
    const parts = key.split(".");
    if (parts.length === 3) return JSON.parse(Buffer.from(parts[1], "base64url").toString()).role;
  } catch {
    return null;
  }
}

// Check key *types* locally. Only the doctor command tests live credentials.
export function checkDeployment({ url, publicKey, serverKey, site }: Deployment, build = false) {
  const errors: string[] = [];
  const demo = !url && !publicKey && !serverKey;
  if (!demo) {
    if (!url || !validOrigin(url)) errors.push("Set NEXT_PUBLIC_SUPABASE_URL to the HTTPS project origin or local loopback URL.");
    if (!publicKey || keyRole(publicKey) !== "anon") errors.push("NEXT_PUBLIC_SUPABASE_ANON_KEY must be an anon or publishable key.");
    if (!build && (!serverKey || keyRole(serverKey) !== "service_role")) errors.push("Set SUPABASE_SERVICE_ROLE_KEY to a server-only service role or secret key.");
    if (!site || !validOrigin(site)) errors.push("Set NEXT_PUBLIC_SITE_URL to the HTTPS site origin or local loopback URL.");
  }
  return { demo, errors };
}
