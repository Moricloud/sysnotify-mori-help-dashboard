// sysnotify / mori-help dashboard actions.
//
// Two clearly separated data sources:
//  1. daily_runs — what each day's actual cleanup recorded (counts before /
//     after, deletions by category, retained items, mori-help summary).
//     Muse writes one row per day via `upsert_daily_run` after each cleanup.
//  2. historical_snapshots — backfilled counts of mail still present in the
//     mailbox when searched. Mail deleted in earlier cleanups is NOT in
//     these numbers, so they must never be read as complete occurrence counts.
//     Muse writes them via `upsert_historical_snapshot`.
//
// `get_dashboard` returns everything stored, for the page and for verification.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc } from "drizzle-orm";
import * as schema from "./schema";

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式需為 YYYY-MM-DD");
const optDate = dateStr.nullable().default(null);
const count = z.number().int().min(0).max(10_000_000);
const optCount = count.nullable().default(null);
const severity = z.enum(["info", "attention", "urgent"]).default("info");

const categoryStat = z.object({
  category: z.string().trim().min(1).max(120),
  /** Events/messages seen in this category that day, if counted. */
  event_count: optCount,
  deleted_count: count.default(0),
  kept_count: optCount,
  note: z.string().max(1000).nullable().default(null),
});

const item = z.object({
  title: z.string().trim().min(1).max(300),
  detail: z.string().max(4000).default(""),
  severity,
  status: z.string().max(300).nullable().default(null),
  host_or_domain: z.string().max(300).nullable().default(null),
  first_seen: optDate,
  last_seen: optDate,
});

const dailyRun = z.object({
  date: dateStr,
  timezone: z.string().max(80).default("Asia/Taipei"),
  summary: z.string().max(4000).default(""),
  sysnotify: z.object({
    before_total: optCount,
    before_unread: optCount,
    /** All mail received since the previous cleanup, up to this cleanup's
     *  completion — the day's new-incoming total, every sender included.
     *  Null when not counted; the page then derives older days from the
     *  mailbox-total change and labels them as estimates. */
    new_incoming_total: optCount,
    /** Only mail that arrived while the cleanup itself was running.
     *  Never a substitute for new_incoming_total. */
    incoming_during: optCount,
    after_total: optCount,
    after_unread: optCount,
    deleted_total: count.default(0),
    categories: z.array(categoryStat).max(100).default([]),
    retained_items: z.array(item).max(100).default([]),
    important_events: z.array(item).max(100).default([]),
  }),
  mori_help: z.object({
    new_customer_count: count.default(0),
    /** All mail received since the previous check, up to this cleanup's
     *  completion — customers, vendors and notices alike, not just
     *  new_customer_count. Null when not counted. */
    new_incoming_total: optCount,
    total: optCount,
    unread: optCount,
    latest_date: optDate,
    summary: z.string().max(4000).default(""),
    items: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(300),
          detail: z.string().max(4000).default(""),
          date: optDate,
        }),
      )
      .max(100)
      .default([]),
  }),
  notes: z.string().max(4000).default(""),
  source_note: z.string().max(1000).nullable().default(null),
});

const existingCategory = z.object({
  category: z.string().trim().min(1).max(120),
  count,
});

const topEvent = z.object({
  event_key: z.string().trim().min(1).max(300),
  category: z.string().max(120).nullable().default(null),
  host_or_domain: z.string().max(300).nullable().default(null),
  count,
  first_seen: optDate,
  last_seen: optDate,
});

const historicalSnapshot = z.object({
  as_of_date: dateStr,
  coverage_start: optDate,
  coverage_end: optDate,
  search_scope: z.string().max(4000).default(""),
  limitations: z.string().max(4000).default(""),
  windows: z
    .array(
      z.object({
        days: z.union([z.literal(30), z.literal(90), z.literal(180)]),
        total_existing: count,
        categories: z.array(existingCategory).max(100).default([]),
        top_events: z.array(topEvent).max(100).default([]),
        /** Weekly (or daily) buckets of still-existing mail, oldest first. */
        series: z
          .array(
            z.object({
              period_start: dateStr,
              period_end: dateStr,
              label: z.string().max(60).nullable().default(null),
              total_existing: count,
            }),
          )
          .max(400)
          .default([]),
        previous_total: optCount,
        change_note: z.string().max(1000).nullable().default(null),
      }),
    )
    .max(3)
    .default([]),
  monthly: z
    .array(
      z.object({
        month: z.string().regex(/^\d{4}-\d{2}$/, "月份格式需為 YYYY-MM"),
        total_existing: count,
        categories: z.array(existingCategory).max(100).default([]),
      }),
    )
    .max(60)
    .default([]),
  mori_help_existing: z
    .object({
      total: optCount,
      unread: optCount,
      latest_date: optDate,
      note: z.string().max(1000).default(""),
    })
    .nullable()
    .default(null),
  notes: z.string().max(4000).default(""),
});

type DailyRun = z.infer<typeof dailyRun>;
type HistoricalSnapshot = z.infer<typeof historicalSnapshot>;

const dailyRunOut = dailyRun.extend({ updated_at: z.string() });
const snapshotOut = historicalSnapshot.extend({ updated_at: z.string() });

const okResponse = z.object({
  ok: z.literal(true),
  key: z.string(),
  updated_at: z.string(),
});

async function loadDashboard(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const runRows = await db
    .select()
    .from(schema.dailyRuns)
    .orderBy(desc(schema.dailyRuns.date));
  const snapRows = await db
    .select()
    .from(schema.historicalSnapshots)
    .orderBy(desc(schema.historicalSnapshots.asOfDate));

  const daily_runs: Array<DailyRun & { updated_at: string }> = [];
  for (const row of runRows) {
    const parsed = dailyRun.safeParse(JSON.parse(row.payload));
    if (parsed.success) {
      daily_runs.push({ ...parsed.data, updated_at: row.updatedAt.toISOString() });
    }
  }
  const historical_snapshots: Array<HistoricalSnapshot & { updated_at: string }> = [];
  for (const row of snapRows) {
    const parsed = historicalSnapshot.safeParse(JSON.parse(row.payload));
    if (parsed.success) {
      historical_snapshots.push({
        ...parsed.data,
        updated_at: row.updatedAt.toISOString(),
      });
    }
  }
  const stamps = [...daily_runs, ...historical_snapshots].map((r) => r.updated_at);
  return {
    daily_runs,
    historical_snapshots,
    coverage: {
      daily_first_date: daily_runs.at(-1)?.date ?? null,
      daily_last_date: daily_runs[0]?.date ?? null,
      daily_count: daily_runs.length,
      historical_as_of: historical_snapshots[0]?.as_of_date ?? null,
    },
    last_updated_at: stamps.length ? stamps.sort().at(-1) ?? null : null,
  };
}

export const Actions = {
  get_dashboard: defineAction({
    description:
      "回傳儀表板全部資料：每日整理實際紀錄、歷史回填現存快照、資料涵蓋範圍與最後更新時間，供頁面顯示與驗證。",
    request: z.object({}),
    response: z.object({
      daily_runs: z.array(dailyRunOut),
      historical_snapshots: z.array(snapshotOut),
      coverage: z.object({
        daily_first_date: z.string().nullable(),
        daily_last_date: z.string().nullable(),
        daily_count: z.number(),
        historical_as_of: z.string().nullable(),
      }),
      last_updated_at: z.string().nullable(),
    }),
    async handler(ctx) {
      return loadDashboard(ctx);
    },
  }),

  upsert_daily_run: defineAction({
    description:
      "以日期（YYYY-MM-DD）為鍵新增或覆寫當日整理摘要：sysnotify 處理前後封數/未讀、分類事件與刪除數、保留待決事項、重要事件，以及 mori-help 新客戶信摘要。每日整理完成後呼叫一次。分類請依異常種類拆分記錄並填 event_count（事件發生次數）：資源用量超額/swap 與 babyxkimo/98goto 例行信分開、Let's Encrypt 失敗與成功分開，不要混在同一分類，趨勢圖依分類事件數判斷升降。兩個信箱都要填 new_incoming_total：自上次整理後至本次整理完成為止新進郵件的總數量，所有寄件者合計（mori-help 含客戶、廠商與通知信，不要只填 new_customer_count；sysnotify 不要以 incoming_during——僅整理進行期間新進——代替總數）。無法確認實際封數時填 null，不要自行推估，頁面會以信箱總數變化推算舊紀錄並標明。",
    request: dailyRun,
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .insert(schema.dailyRuns)
        .values({ date: args.date, payload: JSON.stringify(args), updatedAt: now })
        .onConflictDoUpdate({
          target: schema.dailyRuns.date,
          set: { payload: JSON.stringify(args), updatedAt: now },
        });
      ctx.invalidateQueries();
      return { ok: true, key: args.date, updated_at: now.toISOString() };
    },
  }),

  upsert_historical_snapshot: defineAction({
    description:
      "以 as_of_date 為鍵新增或覆寫歷史回填快照：過去 30/90/180 天與逐月的信箱現存封數（不含過去已刪除信）、主要重複事件的首尾日期、搜尋範圍與限制說明。",
    request: historicalSnapshot,
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .insert(schema.historicalSnapshots)
        .values({
          asOfDate: args.as_of_date,
          payload: JSON.stringify(args),
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.historicalSnapshots.asOfDate,
          set: { payload: JSON.stringify(args), updatedAt: now },
        });
      ctx.invalidateQueries();
      return { ok: true, key: args.as_of_date, updated_at: now.toISOString() };
    },
  }),
} satisfies ActionsModule;
