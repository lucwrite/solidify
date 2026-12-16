import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/gate";
import { put } from "@vercel/blob";
import Replicate from "replicate";
import { getDb } from "@/lib/db";
import { generations } from "@/lib/db/schema";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { COST_PER_GENERATION_USD, DAILY_GENERATION_LIMIT } from "@/lib/config";

async function requireAuth(req: NextRequest) {
  return isAuthed(req.cookies.get("solidify_auth")?.value);
}

function startOfTodayUtc() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

async function countToday(db: ReturnType<typeof getDb>, deviceId: string) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(generations)
    .where(and(eq(generations.deviceId, deviceId), gte(generations.createdAt, startOfTodayUtc())));
  return count;
}

const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });
// Next.js App Router's fetch caches by default, which hangs long-running
// predictions — Replicate's own troubleshooting doc calls this out.
replicate.fetch = (url, options) => fetch(url, { ...options, cache: "no-store" });

export async function GET(req: NextRequest) {
  if (!(await requireAuth(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const rows = await db.select().from(generations).orderBy(desc(generations.createdAt)).limit(50);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(generations);

  const deviceId = req.cookies.get("solidify_device")?.value;
  const usedToday = deviceId ? await countToday(db, deviceId) : 0;

  return NextResponse.json({
    generations: rows,
    totalCount: total,
    totalCost: total * COST_PER_GENERATION_USD,
    usedToday,
    dailyLimit: DAILY_GENERATION_LIMIT,
  });
}

export async function POST(req: NextRequest) {
  if (!(await requireAuth(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Every trigger charges the flat per-run Replicate price regardless of
  // outcome, so the limit is enforced before spending anything.
  const isNewDevice = !req.cookies.get("solidify_device");
  const deviceId = req.cookies.get("solidify_device")?.value ?? crypto.randomUUID();
  const db = getDb();
  if (!isNewDevice) {
    const usedToday = await countToday(db, deviceId);
    if (usedToday >= DAILY_GENERATION_LIMIT) {
      return NextResponse.json(
        { error: `Daily limit reached (${DAILY_GENERATION_LIMIT}/day). Try again tomorrow.` },
        { status: 429 }
      );
    }
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "No image provided" }, { status: 400 });
  }
  if (file.size > 6 * 1024 * 1024) {
    return NextResponse.json({ error: "Image must be under 6MB" }, { status: 400 });
  }

  const blob = await put(`inputs/${Date.now()}-${file.name}`, file, {
    access: "public",
    addRandomSuffix: true,
  });

  const prediction = await replicate.predictions.create({
    model: "tencent/hunyuan-3d-3.1",
    input: {
      image: blob.url,
      enable_pbr: true,
      generate_type: "Normal",
      face_count: 300000,
    },
  });

  const [saved] = await db
    .insert(generations)
    .values({
      inputImageUrl: blob.url,
      replicatePredictionId: prediction.id,
      status: "processing",
      deviceId,
    })
    .returning();

  const res = NextResponse.json(saved);
  if (isNewDevice) {
    res.cookies.set("solidify_device", deviceId, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
