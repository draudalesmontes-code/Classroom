import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isUserAllowed, type AllowlistUser } from "@/lib/auth/allowlist-core";
import { supabaseEnv } from "./env";

export const NOT_INVITED_PATH = "/login?error=not-invited";

export function isPublic(pathname: string): boolean {
  return pathname === "/demo/editor" || pathname.startsWith("/api/demo/") || pathname === "/login" || pathname.startsWith("/auth/");
}

/** Pure decision: an authenticated user who is not on the allowlist must be signed out and rejected. */
export function shouldRejectUser(user: AllowlistUser): boolean {
  return Boolean(user) && !isUserAllowed(user);
}

function continueWith(request: NextRequest): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-homeroom-path", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

/** Copy cookies written by Supabase (e.g. cleared session cookies after signOut) onto another response. */
export function copyCookies(from: NextResponse, to: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) to.cookies.set(cookie);
  return to;
}

export async function updateSession(request: NextRequest) {
  if (request.nextUrl.pathname === "/demo/mvp" || request.nextUrl.pathname.startsWith("/api/demo/")) return continueWith(request);
  const env = supabaseEnv();
  const url = request.nextUrl.clone();
  if (!env) {
    if (isPublic(url.pathname)) return continueWith(request);
    url.pathname = "/login";
    url.search = "?error=config";
    return NextResponse.redirect(url);
  }

  let response = continueWith(request);
  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = continueWith(request);
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const pathname = url.pathname;

  if (shouldRejectUser(data.user)) {
    // The OAuth / magic-link callback does its own check after exchanging the code and
    // must be able to write the fresh session cookies before deciding, so leave it alone.
    if (pathname === "/auth/confirm") return response;
    await supabase.auth.signOut();
    if (pathname === "/login") {
      // Already on the login page: clear the session but don't redirect to ourselves.
      return response;
    }
    if (pathname.startsWith("/api/")) {
      return copyCookies(response, NextResponse.json({ error: "not-invited" }, { status: 403 }));
    }
    return copyCookies(response, NextResponse.redirect(new URL(NOT_INVITED_PATH, request.url)));
  }

  if (!data.user && !isPublic(pathname)) {
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (data.user && pathname === "/login") {
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}
