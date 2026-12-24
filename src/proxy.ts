import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const isProtected = request.nextUrl.pathname.startsWith("/studio");
  const isSignIn = request.nextUrl.pathname === "/sign-in";

  if (!signedIn && isProtected) return NextResponse.redirect(new URL("/sign-in", request.url));
  // A token can outlive its session or account. Studio checks with Supabase and sends
  // those people here, so check the same way before sending anyone back.
  if (signedIn && isSignIn && (await supabase.auth.getUser()).data.user) {
    return NextResponse.redirect(new URL("/studio", request.url));
  }
  return response;
}

export const config = { matcher: ["/studio/:path*", "/sign-in"] };

