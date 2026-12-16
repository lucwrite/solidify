import { NextRequest, NextResponse } from "next/server";
import { gateToken, safeEqual } from "@/lib/gate";


export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const expected = process.env.SITE_PASSWORD;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!expected || !safeEqual(password, expected)) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("solidify_auth", await gateToken(expected), {
    path: "/",
    httpOnly: true,
    sameSite: "strict",
    maxAge: 60 * 60 * 24 * 30,
  });
  // Anonymous per-browser id, separate from the shared password, so the
  // daily generation limit is per-device rather than one pool for everyone.
  if (!req.cookies.get("solidify_device")) {
    res.cookies.set("solidify_device", crypto.randomUUID(), {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
