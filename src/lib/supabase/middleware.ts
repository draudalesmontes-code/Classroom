import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

export function isPublic(pathname: string): boolean {
  return pathname === "/demo/editor" || pathname.startsWith("/api/demo/") || pathname === "/login" || pathname.startsWith("/auth/");
}

function continueWith(request: NextRequest): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-homeroom-path", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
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
  if (!data.user && !isPublic(url.pathname)) {
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (data.user && url.pathname === "/login") {
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}
