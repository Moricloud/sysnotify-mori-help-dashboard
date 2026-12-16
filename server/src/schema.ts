import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per daily mailbox cleanup, keyed by the run date (YYYY-MM-DD).
// The full structured summary lives in `payload` as JSON validated by the
// zod schemas in actions.ts, so the shape can grow without a migration.
export const dailyRuns = sqliteTable("daily_runs", {
  date: text("date").primaryKey(),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

// One row per historical backfill snapshot, keyed by its as-of date.
// These counts describe mail still present in the mailbox at search time;
// mail deleted in earlier cleanups is not included.
export const historicalSnapshots = sqliteTable("historical_snapshots", {
  asOfDate: text("as_of_date").primaryKey(),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
