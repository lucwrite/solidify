import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const generations = pgTable("generations", {
  id: serial("id").primaryKey(),
  inputImageUrl: text("input_image_url").notNull(),
  replicatePredictionId: text("replicate_prediction_id").notNull(),
  status: text("status").notNull().default("processing"), // "processing" | "succeeded" | "failed"
  glbUrl: text("glb_url"), // set once succeeded — re-hosted on Vercel Blob, not Replicate's expiring delivery URL
  errorMessage: text("error_message"),
  deviceId: text("device_id"), // anonymous per-browser cookie id, used for the daily rate limit
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Generation = typeof generations.$inferSelect;
export type NewGeneration = typeof generations.$inferInsert;
