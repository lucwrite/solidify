import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/gate";
import { eq } from "drizzle-orm";
import { put } from "@vercel/blob";
import Replicate from "replicate";
import { getDb } from "@/lib/db";
import { generations } from "@/lib/db/schema";

async function requireAuth(req: NextRequest) {
  return isAuthed(req.cookies.get("solidify_auth")?.value);
}

const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });
replicate.fetch = (url, options) => fetch(url, { ...options, cache: "no-store" });

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAuth(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = getDb();
  const [row] = await db.select().from(generations).where(eq(generations.id, Number(id)));
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Already resolved — nothing to poll.
  if (row.status !== "processing") {
    return NextResponse.json(row);
  }

  const prediction = await replicate.predictions.get(row.replicatePredictionId);

  if (prediction.status === "succeeded") {
    // Replicate's delivery URLs expire — download and re-host on our own
    // Blob store so the model stays viewable/downloadable indefinitely.
    const glbSourceUrl = typeof prediction.output === "string" ? prediction.output : null;
    if (!glbSourceUrl) {
      const [updated] = await db
        .update(generations)
        .set({ status: "failed", errorMessage: "Model returned no output file" })
        .where(eq(generations.id, row.id))
        .returning();
      return NextResponse.json(updated);
    }

    const glbRes = await fetch(glbSourceUrl);
    const glbBlob = await put(`models/${row.id}.glb`, glbRes.body!, {
      access: "public",
      addRandomSuffix: true,
      contentType: "model/gltf-binary",
    });

    const [updated] = await db
      .update(generations)
      .set({ status: "succeeded", glbUrl: glbBlob.url })
      .where(eq(generations.id, row.id))
      .returning();
    return NextResponse.json(updated);
  }

  if (prediction.status === "failed" || prediction.status === "canceled") {
    const [updated] = await db
      .update(generations)
      .set({ status: "failed", errorMessage: prediction.error ? String(prediction.error) : "Generation failed" })
      .where(eq(generations.id, row.id))
      .returning();
    return NextResponse.json(updated);
  }

  // Still starting/processing on Replicate's side.
  return NextResponse.json(row);
}
