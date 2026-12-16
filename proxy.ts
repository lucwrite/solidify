import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "./lib/gate";

export async function proxy(req: NextRequest) {
  const auth = req.cookies.get("solidify_auth");
  const { pathname } = req.nextUrl;

  if (pathname === "/login" || pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  if (!(await isAuthed(auth?.value))) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
