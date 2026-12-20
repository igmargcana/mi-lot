import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";

export async function proxy(request: NextRequest) {
  // Shared links can carry ?lang=pap|nl|en so a visitor opens the page in the sender's chosen language.
  const lang = request.nextUrl.searchParams.get("lang");
  const setLang = isLocale(lang) && request.cookies.get(LOCALE_COOKIE)?.value !== lang ? lang : null;
  if (setLang) request.cookies.set(LOCALE_COOKIE, setLang);
  const response = await updateSession(request);
  if (setLang) response.cookies.set(LOCALE_COOKIE, setLang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
