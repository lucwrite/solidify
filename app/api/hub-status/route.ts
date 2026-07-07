import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { generations } from "@/lib/db/schema";
import { COST_PER_GENERATION_USD } from "@/lib/config";

/**
 * Shared, unauthenticated status contract read by the personal Hub app
 * (~/hub). Every app in the hub exposes the same {app, url, stats,
 * updatedAt} shape at /api/hub-status so adding a new app to the hub only
 * needs one endpoint here + one config entry there.
 */
export async function GET() {
  const db = getDb();
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(generations);

  return NextResponse.json({
    app: "Solidify",
    url: "https://solidify-wheat.vercel.app",
    stats: [
      { label: "Generations", value: total },
      { label: "Total spent", value: `$${(total * COST_PER_GENERATION_USD).toFixed(2)}` },
    ],
    updatedAt: new Date().toISOString(),
  });
}
