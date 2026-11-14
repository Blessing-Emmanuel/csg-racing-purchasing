import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";

/**
 * Runs before every page request (Next.js 16 calls this "proxy"; it used to
 * be "middleware"). It:
 *   1. refreshes the Supabase session cookie, and
 *   2. sends anyone who isn't an active, signed-in member to /login.
 *
 * This is only the first line of defence. Row Level Security in the database
 * is what actually protects the data.
 */

// Pages anyone can open without signing in.
const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/auth/confirm", "/confirm-email", "/api/"];

function isPublic(path: string) {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`));
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Redirects must carry any refreshed cookies with them.
  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    const [pathname, query] = path.split("?");
    url.pathname = pathname;
    url.search = query ? `?${query}` : "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  const path = request.nextUrl.pathname;
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    if (isPublic(path)) return response;
    const next = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return redirectTo(`/login${next}`);
  }

  // Signed in: make sure they're still an active member. RLS only returns the
  // members row to active members, so "no row" means inactive.
  if (!path.startsWith("/api/") && !path.startsWith("/auth/") && path !== "/confirm-email") {
    const { data: member } = await supabase
      .from("members")
      .select("id")
      .eq("auth_user_id", userId)
      .eq("active", true)
      .maybeSingle();
    if (!member) {
      await supabase.auth.signOut();
      return redirectTo("/login?error=inactive");
    }
    if (path === "/login" || path === "/signup") return redirectTo("/");
  }

  return response;
}

export const config = {
  // Skip static files and images.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logos/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
