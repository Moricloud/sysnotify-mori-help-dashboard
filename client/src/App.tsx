import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
Bar,
BarChart,
CartesianGrid,
Cell,
ResponsiveContainer,
Tooltip,
XAxis,
YAxis,
} from "recharts";
import { api, type ApiResponse } from "./api";

type Dashboard = ApiResponse<typeof api, "get_dashboard">;
type DailyRun = Dashboard["daily_runs"][number];
type Snapshot = Dashboard["historical_snapshots"][number];
type Item = DailyRun["sysnotify"]["retained_items"][number];

const PALETTE = [
  "#0f766e", "#16324f", "#b45309", "#7c5cbf", "#b42318",
  "#2e7fb8", "#5b8c2a", "#c2517d", "#64748b", "#8a6d1f",
];

const fmt = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("zh-TW");

function parseDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}
function toKey(d: Date): string {
  const p = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addDays(s: string, days: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return toKey(d);
}
function shortDate(s: string | null | undefined): string {
  if (!s) return "—";
  const d = parseDate(s);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
function fullDate(s: string): string {
  const d = parseDate(s);
  const week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()] ?? "";
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日（週${week}）`;
}
function stamp(iso: string | null): string {
  if (!iso) return "尚無紀錄";
  return new Date(iso).toLocaleString("zh-TW", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function SectionTitle({ children, sub }: { children: string; sub?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-lg font-bold text-[var(--text)]">{children}</h2>
      {sub ? <p className="mt-0.5 text-sm text-[var(--dim)]">{sub}</p> : null}
    </div>
  );
}

function SeverityPill({ severity }: { severity: Item["severity"] }) {
  const map = {
    info: ["一般", "var(--teal-bg)", "var(--accent)"],
    attention: ["需注意", "var(--amber-bg)", "var(--amber)"],
    urgent: ["重要", "var(--red-bg)", "var(--red)"],
  } as const;
  const [label, bg, fg] = map[severity];
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold"
      style={{ background: bg, color: fg }}
    >
      {label}
    </span>
  );
}

function ItemList({ items, empty }: { items: Item[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-[var(--dim)]">{empty}</p>;
  return (
    <ul className="divide-y divide-[var(--border)]">
      {items.map((it, i) => (
        <li key={`${it.title}-${i}`} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-[var(--text)]">{it.title}</p>
            <SeverityPill severity={it.severity} />
          </div>
          {it.detail ? (
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{it.detail}</p>
          ) : null}
          <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-[var(--dim)]">
            {it.host_or_domain ? <span>主機／網域：{it.host_or_domain}</span> : null}
            {it.first_seen ? <span>首次：{it.first_seen}</span> : null}
            {it.last_seen ? <span>最近：{it.last_seen}</span> : null}
            {it.status ? <span className="font-semibold text-[var(--amber)]">{it.status}</span> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Horizontal category bars; values are counts, axis starts at zero. */
function CategoryChart({
  data,
  valueLabel,
}: {
  data: Array<{ name: string; value: number }>;
  valueLabel: string;
}) {
  if (!data.length) return <p className="text-sm text-[var(--dim)]">沒有分類數據。</p>;
  const height = Math.max(120, data.length * 38 + 24);
  return (
    <div style={{ height }} role="img" aria-label={`${valueLabel}分類圖`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 4, right: 36, top: 4, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" domain={[0, "dataMax"]} tick={{ fontSize: 12, fill: "var(--dim)" }} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={118}
            tick={{ fontSize: 12, fill: "var(--text)" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(v) => [`${fmt(Number(v))} 封`, valueLabel]}
            contentStyle={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: 10, color: "var(--text)", fontSize: 13,
            }}
          />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} label={{ position: "right", fontSize: 12, fill: "var(--dim)" }}>
            {data.map((d, i) => (
              <Cell key={d.name} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatTile({
  label, value, sub, tone,
}: {
  label: string; value: string; sub?: string; tone?: "amber" | "teal" | "navy";
}) {
  const color =
    tone === "amber" ? "var(--amber)" : tone === "teal" ? "var(--accent)" : "var(--navy)";
  return (
    <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4">
      <p className="text-sm font-medium text-[var(--dim)]">{label}</p>
      <p className="num mt-1 text-4xl font-bold leading-none" style={{ color }}>{value}</p>
      {sub ? <p className="num mt-2 text-sm text-[var(--dim)]">{sub}</p> : null}
    </div>
  );
}

type WindowDays = 30 | 90 | 180;

type CatKind = "anomaly" | "noise";
interface Canon {
  key: string;
  name: string;
  kind: CatKind;
}

/** Map the free-text category names written by each cleanup onto stable
 *  anomaly kinds, so the same event type trends together across days even
 *  when the recorded label varies slightly. Routine noise is kept apart. */
function canonicalCategory(raw: string): Canon {
  const s = raw.toLowerCase();
  if (s.includes("babyxkimo") || s.includes("98goto"))
    return { key: "babyxkimo", name: "babyxkimo／98goto", kind: "noise" };
  if (s.includes("opinion") || s.includes("survey"))
    return { key: "opinion-survey", name: "opinion survey", kind: "noise" };
  if (s.includes("cron") || s.includes("anacron"))
    return { key: "cron", name: "Cron／Anacron", kind: "noise" };
  if (s.includes("nas")) return { key: "nas", name: "NAS Warning", kind: "anomaly" };
  if (s.includes("let's encrypt") || s.includes("letsencrypt") || s.includes("certbot")) {
    if (raw.includes("成功"))
      return { key: "letsencrypt-ok", name: "Let's Encrypt 成功", kind: "noise" };
    if (raw.includes("失敗"))
      return { key: "letsencrypt", name: "Let's Encrypt 失敗", kind: "anomaly" };
    return {
      key: "letsencrypt-mixed",
      name: "Let's Encrypt（失敗／成功未拆分）",
      kind: "anomaly",
    };
  }
  if (s.includes("dmarc")) return { key: "dmarc", name: "DMARC", kind: "anomaly" };
  if (s.includes("max_children"))
    return { key: "max-children", name: "max_children", kind: "anomaly" };
  if (s.includes("t20") || s.includes("ups"))
    return { key: "t20-ups", name: "T20 UPS", kind: "anomaly" };
  if (s.includes("defender")) return { key: "defender", name: "Defender", kind: "anomaly" };
  if (s.includes("package update"))
    return { key: "package-update", name: "Package Update Manager", kind: "anomaly" };
  if (s.includes("cpu")) return { key: "cpu", name: "CPU threshold", kind: "anomaly" };
  if (s.includes("docker")) return { key: "docker", name: "Docker", kind: "anomaly" };
  if (s.includes("undeliverable") || s.includes("spamhaus") || raw.includes("退信"))
    return { key: "undeliverable", name: "Undeliverable／Spamhaus", kind: "anomaly" };
  if (
    raw.includes("資源") || raw.includes("用量") || raw.includes("配額") ||
    s.includes("quota") || s.includes("swap") || raw.includes("磁碟")
  )
    return { key: "resource", name: "資源用量超額", kind: "anomaly" };
  return { key: `raw:${raw}`, name: raw, kind: "anomaly" };
}

const KNOWN_CATEGORIES: Canon[] = [
  "NAS Warning", "Let's Encrypt 失敗", "資源用量超額", "Undeliverable／Spamhaus",
  "Docker", "CPU threshold", "Package Update Manager", "Defender", "DMARC",
  "max_children", "T20 UPS", "Cron／Anacron", "babyxkimo／98goto", "opinion survey",
].map(canonicalCategory);

/** Event occurrences for one recorded category. Prefer the recorded
 *  event_count; older rows without it are estimated from deleted + kept. */
function eventCountOf(c: DailyRun["sysnotify"]["categories"][number]): {
  value: number;
  estimated: boolean;
} {
  if (c.event_count != null) return { value: c.event_count, estimated: false };
  return { value: c.deleted_count + (c.kept_count ?? 0), estimated: true };
}

type TrendStatus = "new" | "rising" | "falling" | "flat" | "insufficient";

const STATUS_STYLE: Record<TrendStatus, { label: string; bg: string; fg: string }> = {
  new: { label: "新出現", bg: "var(--red-bg)", fg: "var(--red)" },
  rising: { label: "上升", bg: "var(--red-bg)", fg: "var(--red)" },
  falling: { label: "下降", bg: "var(--teal-bg)", fg: "var(--accent)" },
  flat: { label: "持平", bg: "var(--surface-alt)", fg: "var(--dim)" },
  insufficient: { label: "資料不足", bg: "var(--amber-bg)", fg: "var(--amber)" },
};

function StatusBadge({ status, label }: { status: TrendStatus; label?: string }) {
  const st = STATUS_STYLE[status];
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold"
      style={{ background: st.bg, color: st.fg }}
    >
      {label ?? st.label}
    </span>
  );
}

/** Small per-category bar trend. null = no record that day/week (gap),
 *  0 = recorded day with no event of this kind. */
function Sparkline({
  points,
  status,
  label,
  unit = "次",
}: {
  points: Array<{ label: string; value: number | null }>;
  status: TrendStatus;
  label: string;
  unit?: string;
}) {
  const max = Math.max(1, ...points.map((p) => p.value ?? 0));
  const color =
    status === "new" || status === "rising"
      ? "var(--red)"
      : status === "falling"
        ? "var(--accent)"
        : status === "insufficient"
          ? "var(--amber)"
          : "var(--dim)";
  return (
    <div>
      <div
        className="flex h-12 items-end gap-[2px]"
        role="img"
        aria-label={`${label}：${points
          .map((p) => `${p.label} ${p.value == null ? "未記錄" : `${p.value} ${unit}`}`)
          .join("、")}`}
      >
        {points.map((p, i) => (
          <div
            key={`${p.label}-${i}`}
            title={`${p.label}：${p.value == null ? "未記錄" : `${p.value} ${unit}`}`}
            className="min-w-[3px] flex-1 rounded-t-[2px]"
            style={
              p.value == null
                ? { height: 3, background: "var(--border)", opacity: 0.55 }
                : p.value === 0
                  ? { height: 3, background: "var(--dim)", opacity: 0.45 }
                  : {
                      height: `${Math.max(14, (p.value / max) * 100)}%`,
                      background: color,
                    }
            }
          />
        ))}
      </div>
      <div className="num mt-1 flex justify-between text-xs text-[var(--dim)]">
        <span>{points[0]?.label ?? ""}</span>
        <span>最高 {fmt(max === 1 && points.every((p) => !p.value) ? 0 : max)} {unit}</span>
        <span>{points.at(-1)?.label ?? ""}</span>
      </div>
    </div>
  );
}

interface CatTrend {
  canon: Canon;
  total: number;
  estimated: boolean;
  series: Array<{ label: string; value: number | null }>;
  firstInWindow: string | null;
  lastInWindow: string | null;
  prevTotal: number;
  status: TrendStatus;
  delta: number | null;
  pct: number | null;
  provisional: { firstRate: number; secondRate: number; pct: number | null } | null;
}

function signed(n: number): string {
  return n > 0 ? `+${fmt(n)}` : fmt(n);
}
function pctText(pct: number | null): string {
  if (pct == null) return "前一期間為 0";
  return `${pct > 0 ? "+" : ""}${Math.round(pct)}%`;
}
function rateText(r: number): string {
  return r >= 10 ? r.toFixed(0) : r.toFixed(2).replace(/0$/, "");
}

function dailyCategoryTrends(runs: DailyRun[], days: WindowDays) {
  const anchor = runs[0]?.date;
  if (!anchor) return null;
  const start = addDays(anchor, -(days - 1));
  const prevStart = addDays(start, -days);
  const prevEnd = addDays(start, -1);
  const inWindow = runs.filter((r) => r.date >= start && r.date <= anchor);
  const prevRuns = runs.filter((r) => r.date >= prevStart && r.date <= prevEnd);
  const byDate = new Map(inWindow.map((r) => [r.date, r]));
  const earliestRecorded = runs.at(-1)?.date ?? anchor;

  // Per-run canonical event counts.
  const unsplitResourceDates: string[] = [];
  const perRun = new Map<string, Map<string, { value: number; estimated: boolean }>>();
  const canonByKey = new Map<string, Canon>();
  const firstSeen = new Map<string, string>();
  for (const r of [...runs].sort((a, b) => a.date.localeCompare(b.date))) {
    const m = new Map<string, { value: number; estimated: boolean }>();
    for (const c of r.sysnotify.categories) {
      const canon = canonicalCategory(c.category);
      canonByKey.set(canon.key, canon);
      const ev = eventCountOf(c);
      const cur = m.get(canon.key) ?? { value: 0, estimated: false };
      cur.value += ev.value;
      cur.estimated = cur.estimated || ev.estimated;
      m.set(canon.key, cur);
      if (ev.value > 0 && !firstSeen.has(canon.key)) firstSeen.set(canon.key, r.date);
      if (
        canon.key !== "resource" &&
        c.note &&
        (c.note.includes("資源用量") || c.note.toLowerCase().includes("swap")) &&
        !unsplitResourceDates.includes(r.date)
      )
        unsplitResourceDates.push(r.date);
    }
    perRun.set(r.date, m);
  }

  const sumOver = (rs: DailyRun[], key: string) => {
    let total = 0;
    let estimated = false;
    for (const r of rs) {
      const v = perRun.get(r.date)?.get(key);
      if (v) {
        total += v.value;
        estimated = estimated || v.estimated;
      }
    }
    return { total, estimated };
  };

  // A comparison against the previous equal-length period is only honest
  // when both periods have a reasonable number of recorded days.
  const prevValid =
    inWindow.length >= days / 2 && prevRuns.length >= days / 2;

  // Provisional within-period direction: second half of recorded days vs
  // first half, per recorded day. Needs at least 8 recorded days.
  const sortedWindow = [...inWindow].sort((a, b) => a.date.localeCompare(b.date));
  const provisionalFor = (key: string) => {
    if (sortedWindow.length < 8) return null;
    const half = Math.floor(sortedWindow.length / 2);
    const first = sortedWindow.slice(0, half);
    const second = sortedWindow.slice(half);
    const firstRate = sumOver(first, key).total / first.length;
    const secondRate = sumOver(second, key).total / second.length;
    return {
      firstRate,
      secondRate,
      pct: firstRate > 0 ? ((secondRate - firstRate) / firstRate) * 100 : null,
    };
  };

  const grain = days === 30 ? "逐日事件數" : "逐週事件數（每 7 天一格）";
  const buckets: Array<{ label: string; dates: string[] }> = [];
  if (days === 30) {
    for (let i = 0; i < days; i++) {
      const date = addDays(start, i);
      buckets.push({ label: shortDate(date), dates: [date] });
    }
  } else {
    for (let offset = 0; offset < days; offset += 7) {
      const bucketStart = addDays(start, offset);
      const dates = Array.from(
        { length: Math.min(7, days - offset) },
        (_, i) => addDays(bucketStart, i),
      );
      buckets.push({ label: shortDate(bucketStart), dates });
    }
  }

  const keys = new Set<string>();
  for (const r of [...inWindow, ...prevRuns]) {
    for (const key of perRun.get(r.date)?.keys() ?? []) keys.add(key);
  }

  const trends: CatTrend[] = [];
  for (const key of keys) {
    const canon = canonByKey.get(key);
    if (!canon) continue;
    const cur = sumOver(inWindow, key);
    const prev = sumOver(prevRuns, key);
    if (cur.total === 0 && prev.total === 0) continue;

    const series = buckets.map((b) => {
      const recorded = b.dates.filter((d) => byDate.has(d));
      if (!recorded.length) return { label: b.label, value: null };
      return {
        label: b.label,
        value: recorded.reduce(
          (s, d) => s + (perRun.get(d)?.get(key)?.value ?? 0),
          0,
        ),
      };
    });
    const activeDates = sortedWindow
      .filter((r) => (perRun.get(r.date)?.get(key)?.value ?? 0) > 0)
      .map((r) => r.date);
    const first = firstSeen.get(key) ?? null;
    const isNew =
      cur.total > 0 &&
      prev.total === 0 &&
      first != null &&
      first >= start &&
      first > earliestRecorded;
    const provisional = prevValid ? null : provisionalFor(key);

    let status: TrendStatus;
    let delta: number | null = null;
    let pct: number | null = null;
    if (prevValid) {
      delta = cur.total - prev.total;
      pct = prev.total > 0 ? (delta / prev.total) * 100 : null;
    }
    if (isNew) {
      status = "new";
    } else if (prevValid && delta != null) {
      status =
        delta === 0 || (pct != null && Math.abs(pct) <= 10 && Math.abs(delta) <= 2)
          ? "flat"
          : delta > 0
            ? "rising"
            : "falling";
    } else if (provisional) {
      const p = provisional.pct;
      status =
        provisional.secondRate === provisional.firstRate ||
        (p != null && Math.abs(p) <= 10)
          ? "flat"
          : provisional.secondRate > provisional.firstRate
            ? "rising"
            : "falling";
    } else {
      status = "insufficient";
    }

    trends.push({
      canon,
      total: cur.total,
      estimated: cur.estimated,
      series,
      firstInWindow: activeDates[0] ?? null,
      lastInWindow: activeDates.at(-1) ?? null,
      prevTotal: prev.total,
      status,
      delta,
      pct,
      provisional,
    });
  }

  const rank: Record<TrendStatus, number> = {
    new: 0, rising: 1, insufficient: 2, flat: 3, falling: 4,
  };
  trends.sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      (b.delta ?? 0) - (a.delta ?? 0) ||
      b.total - a.total,
  );

  // Repeated retained/important items across recorded days (host level).
  const eventMap = new Map<string, { title: string; host: string | null; days: Set<string> }>();
  for (const r of inWindow) {
    for (const it of [...r.sysnotify.retained_items, ...r.sysnotify.important_events]) {
      const k = it.host_or_domain ?? it.title;
      const cur = eventMap.get(k) ?? { title: it.title, host: it.host_or_domain, days: new Set<string>() };
      cur.days.add(r.date);
      eventMap.set(k, cur);
    }
  }
  const topEvents = [...eventMap.values()]
    .map((e) => {
      const dates = [...e.days].sort();
      return {
        title: e.title, host: e.host, count: dates.length,
        first: dates[0] ?? null, last: dates.at(-1) ?? null,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    start, anchor, recordedDays: inWindow.length,
    prevRecordedDays: prevRuns.length, prevValid,
    earliestRecorded, trends, grain, topEvents,
    anyEstimated: trends.some((t) => t.estimated),
    unsplitResourceDates: unsplitResourceDates.filter(
      (d) => d >= start && d <= anchor,
    ),
  };
}

function CategoryTrendRow({
  trend, days, prevValid, prevRecordedDays,
}: {
  trend: CatTrend;
  days: WindowDays;
  prevValid: boolean;
  prevRecordedDays: number;
}) {
  const highlight =
    trend.canon.kind === "anomaly" &&
    (trend.status === "new" || trend.status === "rising");
  return (
    <li
      className="rounded-[var(--radius)] p-3 sm:p-4"
      style={{ background: highlight ? "var(--red-bg)" : "var(--surface-alt)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-bold text-[var(--text)]">{trend.canon.name}</h4>
          <StatusBadge status={trend.status} />
          {trend.canon.kind === "noise" ? (
            <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--dim)]">
              例行噪音
            </span>
          ) : null}
          {trend.estimated ? (
            <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--dim)]">
              含推估
            </span>
          ) : null}
        </div>
        <p className="num text-sm text-[var(--dim)]">
          本期{" "}
          <span className="text-2xl font-bold leading-none text-[var(--text)]">
            {fmt(trend.total)}
          </span>{" "}
          次
        </p>
      </div>
      <div className="mt-2">
        <Sparkline
          points={trend.series}
          status={trend.status}
          label={`${trend.canon.name}事件數趨勢`}
        />
      </div>
      <p className="num mt-1 text-sm leading-relaxed text-[var(--dim)]">
        {trend.firstInWindow
          ? `期間內首次 ${trend.firstInWindow} · 最近 ${trend.lastInWindow ?? "—"}`
          : "本期未出現（前一期間有紀錄）"}
        {" · "}
        {prevValid && trend.delta != null ? (
          <>
            前一個 {days} 天 {fmt(trend.prevTotal)} 次 → 本期 {fmt(trend.total)} 次，
            增減{" "}
            <span
              className="font-bold"
              style={{
                color:
                  trend.status === "rising" || trend.status === "new"
                    ? "var(--red)"
                    : trend.status === "falling"
                      ? "var(--accent)"
                      : "var(--dim)",
              }}
            >
              {signed(trend.delta)} 次（{pctText(trend.pct)}）
            </span>
          </>
        ) : trend.provisional ? (
          <>
            前一個等長期間紀錄不足（{prevRecordedDays} 天）；期間內後半段平均{" "}
            {rateText(trend.provisional.secondRate)} 次／天 vs 前半段{" "}
            {rateText(trend.provisional.firstRate)} 次／天（
            {pctText(trend.provisional.pct)}），僅供參考
          </>
        ) : (
          <>前一個等長期間紀錄不足（{prevRecordedDays} 天），尚無法比較增減</>
        )}
      </p>
    </li>
  );
}

interface IncomingValue {
  value: number | null;
  estimated: boolean;
}

/** New-incoming total per mailbox per day. The recorded
 *  new_incoming_total wins; older rows that never recorded it are derived
 *  from the mailbox-total change since the previous cleanup (before_total
 *  minus the previous after_total for sysnotify, total minus previous
 *  total for mori-help) and flagged as estimates — manual deletions
 *  between cleanups would make them undercounts. */
function incomingByDate(
  runs: DailyRun[],
): Map<string, { sysnotify: IncomingValue; moriHelp: IncomingValue }> {
  const asc = [...runs].sort((a, b) => a.date.localeCompare(b.date));
  const out = new Map<string, { sysnotify: IncomingValue; moriHelp: IncomingValue }>();
  asc.forEach((run, i) => {
    const prev = asc[i - 1];
    const derive = (
      recorded: number | null,
      current: number | null,
      previous: number | null | undefined,
    ): IncomingValue => {
      if (recorded != null) return { value: recorded, estimated: false };
      if (current != null && previous != null && current - previous >= 0)
        return { value: current - previous, estimated: true };
      return { value: null, estimated: false };
    };
    out.set(run.date, {
      sysnotify: derive(
        run.sysnotify.new_incoming_total,
        run.sysnotify.before_total,
        prev?.sysnotify.after_total,
      ),
      moriHelp: derive(
        run.mori_help.new_incoming_total,
        run.mori_help.total,
        prev?.mori_help.total,
      ),
    });
  });
  return out;
}

function incomingText(v: IncomingValue | undefined): string {
  if (!v || v.value == null) return "未記錄";
  return `${fmt(v.value)} 封${v.estimated ? "（推算）" : ""}`;
}

interface MailboxIncomingTrend {
  key: "sysnotify" | "moriHelp";
  name: string;
  total: number;
  knownDays: number;
  latest: { date: string; value: number; estimated: boolean } | null;
  peak: { date: string; value: number } | null;
  series: Array<{ label: string; value: number | null }>;
  prevTotal: number;
  prevValid: boolean;
  delta: number | null;
  pct: number | null;
  anyEstimated: boolean;
}

function incomingTrends(runs: DailyRun[], days: WindowDays) {
  const anchor = runs[0]?.date;
  if (!anchor) return null;
  const start = addDays(anchor, -(days - 1));
  const prevStart = addDays(start, -days);
  const prevEnd = addDays(start, -1);
  const byDate = incomingByDate(runs);

  const buckets: Array<{ label: string; dates: string[] }> = [];
  if (days === 30) {
    for (let i = 0; i < days; i++) {
      const date = addDays(start, i);
      buckets.push({ label: shortDate(date), dates: [date] });
    }
  } else {
    for (let offset = 0; offset < days; offset += 7) {
      const bucketStart = addDays(start, offset);
      buckets.push({
        label: shortDate(bucketStart),
        dates: Array.from({ length: Math.min(7, days - offset) }, (_, i) =>
          addDays(bucketStart, i),
        ),
      });
    }
  }

  const boxes: MailboxIncomingTrend[] = (
    [
      { key: "sysnotify", name: "sysnotify" },
      { key: "moriHelp", name: "mori-help" },
    ] as const
  ).map(({ key, name }) => {
    const entries = runs
      .map((r) => ({ date: r.date, ...(byDate.get(r.date)?.[key] ?? { value: null, estimated: false }) }))
      .filter(
        (e): e is { date: string; value: number; estimated: boolean } =>
          e.value != null,
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    const inWindow = entries.filter((e) => e.date >= start && e.date <= anchor);
    const prev = entries.filter((e) => e.date >= prevStart && e.date <= prevEnd);
    const total = inWindow.reduce((s, e) => s + e.value, 0);
    const prevTotal = prev.reduce((s, e) => s + e.value, 0);
    const prevValid = inWindow.length >= days / 2 && prev.length >= days / 2;
    const delta = prevValid ? total - prevTotal : null;
    return {
      key,
      name,
      total,
      knownDays: inWindow.length,
      latest: inWindow.at(-1) ?? null,
      peak: inWindow.length
        ? inWindow.reduce((best, e) => (e.value > best.value ? e : best))
        : null,
      series: buckets.map((b) => {
        const known = b.dates
          .map((d) => byDate.get(d)?.[key].value)
          .filter((v): v is number => v != null);
        return {
          label: b.label,
          value: known.length ? known.reduce((s, v) => s + v, 0) : null,
        };
      }),
      prevTotal,
      prevValid,
      delta,
      pct: delta != null && prevTotal > 0 ? (delta / prevTotal) * 100 : null,
      anyEstimated: inWindow.some((e) => e.estimated),
    };
  });
  return { start, anchor, boxes };
}

/** Secondary statistic, shown after the category trends: how much new
 *  mail arrived in each mailbox, per day. Kept visually quiet on purpose. */
function IncomingTrendSection({ runs, days }: { runs: DailyRun[]; days: WindowDays }) {
  const data = useMemo(() => incomingTrends(runs, days), [runs, days]);
  if (!data) return null;
  return (
    <div className="mt-6 border-t border-[var(--border)] pt-5">
      <h3 className="font-semibold text-[var(--text)]">新進郵件總數趨勢（次要統計）</h3>
      <p className="num mt-1 text-sm leading-relaxed text-[var(--dim)]">
        {data.start} ～ {data.anchor}，兩信箱各自在每日整理涵蓋期間
        （自上次整理後至本次整理完成）新進的總封數，所有寄件者合計；
        {days === 30 ? "逐日" : "逐週合計"}顯示，空白格＝該日未記錄，不是 0。
        資料來自每日實際紀錄，與上方資料來源切換無關。
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {data.boxes.map((box) => (
          <div key={box.key} className="rounded-[var(--radius)] bg-[var(--surface-alt)] p-3 sm:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h4 className="font-bold text-[var(--text)]">{box.name}</h4>
              <p className="num text-sm text-[var(--dim)]">
                {box.latest
                  ? `最近 ${box.latest.date} 新進 ${fmt(box.latest.value)} 封${box.latest.estimated ? "（推算）" : ""}`
                  : "期間內尚無新進總數紀錄"}
              </p>
            </div>
            <div className="mt-2">
              <Sparkline
                points={box.series}
                status="flat"
                unit="封"
                label={`${box.name}新進郵件總數趨勢`}
              />
            </div>
            <p className="num mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {box.knownDays ? (
                <>
                  近 {days} 天合計 {fmt(box.total)} 封（{box.knownDays} 天有紀錄，平均{" "}
                  {rateText(box.total / box.knownDays)} 封／天）
                  {box.peak ? ` · 最高 ${box.peak.date} ${fmt(box.peak.value)} 封` : ""}
                  {" · "}
                  {box.prevValid && box.delta != null
                    ? `前一個 ${days} 天合計 ${fmt(box.prevTotal)} 封，增減 ${signed(box.delta)} 封（${pctText(box.pct)}）`
                    : "紀錄天數不足，尚不與前一期間比較增減"}
                </>
              ) : (
                "尚無可統計的新進總數，之後每日整理記錄後會出現在這裡。"
              )}
            </p>
          </div>
        ))}
      </div>
      {data.boxes.some((b) => b.anyEstimated) ? (
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          標「推算」者為舊紀錄未填新進總數，以信箱總數變化推算
          （上次整理後至本次處理前；期間若有手動刪除會低估）。
          之後每日整理直接記錄實際新進總數，即不再推算。
        </p>
      ) : null}
    </div>
  );
}

interface HistTrend {
  canon: Canon;
  count: number;
  monthly: Array<{ label: string; value: number | null }>;
  status: TrendStatus;
  compareText: string;
}

function historicalCategoryTrends(snapshot: Snapshot, days: WindowDays): HistTrend[] {
  const winByDays = new Map(snapshot.windows.map((w) => [w.days, w]));
  const current = winByDays.get(days);
  if (!current) return [];
  const merge = (cats: Array<{ category: string; count: number }>) => {
    const m = new Map<string, { canon: Canon; count: number }>();
    for (const c of cats) {
      const canon = canonicalCategory(c.category);
      const cur = m.get(canon.key) ?? { canon, count: 0 };
      cur.count += c.count;
      m.set(canon.key, cur);
    }
    return m;
  };
  const curMap = merge(current.categories);

  // Older band derived from the wider window, as a per-day existing rate.
  let olderMap: Map<string, { canon: Canon; count: number }> | null = null;
  let olderDays = 0;
  if (days === 30 && winByDays.has(90)) {
    olderMap = merge(winByDays.get(90)?.categories ?? []);
    olderDays = 60;
  } else if (days === 90 && winByDays.has(180)) {
    olderMap = merge(winByDays.get(180)?.categories ?? []);
    olderDays = 90;
  }

  // Monthly existing counts, filling gaps between first and last month.
  const monthlySorted = [...snapshot.monthly].sort((a, b) => a.month.localeCompare(b.month));
  const monthKeys: string[] = [];
  if (monthlySorted.length) {
    const first = monthlySorted[0]?.month ?? "";
    const last = monthlySorted.at(-1)?.month ?? first;
    const [fy = 1970, fm = 1] = first.split("-").map(Number);
    const [ly = fy, lm = fm] = last.split("-").map(Number);
    for (let y = fy, m = fm; y < ly || (y === ly && m <= lm); ) {
      monthKeys.push(`${y}-${String(m).padStart(2, "0")}`);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
  }
  const monthlyMaps = new Map(
    monthlySorted.map((mo) => [mo.month, merge(mo.categories)]),
  );

  const keys = new Set([...curMap.keys(), ...(olderMap?.keys() ?? [])]);
  const out: HistTrend[] = [];
  for (const key of keys) {
    const canon = curMap.get(key)?.canon ?? olderMap?.get(key)?.canon;
    if (!canon) continue;
    const count = curMap.get(key)?.count ?? 0;
    const olderTotal = olderMap ? Math.max(0, (olderMap.get(key)?.count ?? 0) - count) : null;
    if (count === 0 && !olderTotal) continue;

    let status: TrendStatus = "insufficient";
    let compareText = "沒有更早期間可比較現存速率";
    if (olderMap && olderTotal != null && olderDays > 0) {
      const recentRate = count / days;
      const olderRate = olderTotal / olderDays;
      if (olderTotal === 0 && count > 0) {
        status = "new";
        compareText = `前 ${olderDays} 天無現存，近 ${days} 天現存 ${fmt(count)} 封`;
      } else if (count === 0 && olderTotal > 0) {
        status = "falling";
        compareText = `近 ${days} 天無現存，前 ${olderDays} 天現存 ${fmt(olderTotal)} 封`;
      } else {
        const pct = olderRate > 0 ? ((recentRate - olderRate) / olderRate) * 100 : null;
        status =
          pct == null || Math.abs(pct) <= 10 ? "flat" : pct > 0 ? "rising" : "falling";
        compareText =
          `現存速率近 ${days} 天 ${rateText(recentRate)} 封／天 vs 前 ${olderDays} 天 ` +
          `${rateText(olderRate)} 封／天（${pctText(pct)}）`;
      }
    }
    out.push({
      canon,
      count,
      monthly: monthKeys.map((mk) => ({
        label: mk.slice(2),
        value: monthlyMaps.get(mk)?.get(key)?.count ?? 0,
      })),
      status,
      compareText,
    });
  }
  const rank: Record<TrendStatus, number> = {
    new: 0, rising: 1, insufficient: 2, flat: 3, falling: 4,
  };
  out.sort((a, b) => rank[a.status] - rank[b.status] || b.count - a.count);
  return out;
}

function Segmented<T extends string | number>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="text-sm font-medium text-[var(--dim)]">{label}</span>
      <div className="flex rounded-full bg-[var(--surface-alt)] p-1">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className="rounded-full px-3.5 text-sm font-semibold transition-colors"
            style={
              value === o.value
                ? { background: "var(--navy)", color: "#fff" }
                : { color: "var(--dim)" }
            }
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type KindFilter = "anomaly" | "noise" | "all";
const kindMatches = (filter: KindFilter, kind: CatKind) =>
  filter === "all" || filter === kind;

function Trends({ runs, snapshot }: { runs: DailyRun[]; snapshot: Snapshot | null }) {
  const [source, setSource] = useState<"daily" | "historical">("daily");
  const [days, setDays] = useState<WindowDays>(30);
  const [kindFilter, setKindFilter] = useState<KindFilter>("anomaly");
  const daily = useMemo(() => dailyCategoryTrends(runs, days), [runs, days]);
  const histWindow = snapshot?.windows.find((w) => w.days === days) ?? null;
  const histTrends = useMemo(
    () => (snapshot ? historicalCategoryTrends(snapshot, days) : []),
    [snapshot, days],
  );

  const dailyShown = daily?.trends.filter((t) => kindMatches(kindFilter, t.canon.kind)) ?? [];
  const dailyUnseen = KNOWN_CATEGORIES.filter(
    (k) =>
      kindMatches(kindFilter, k.kind) &&
      !daily?.trends.some(
        (t) =>
          t.total > 0 &&
          (t.canon.key === k.key ||
            (k.key === "letsencrypt" && t.canon.key.startsWith("letsencrypt"))),
      ),
  );
  const histShown = histTrends.filter((t) => kindMatches(kindFilter, t.canon.kind));
  const histUnseen = KNOWN_CATEGORIES.filter(
    (k) =>
      kindMatches(kindFilter, k.kind) &&
      !histTrends.some(
        (t) =>
          t.count > 0 &&
          (t.canon.key === k.key ||
            (k.key === "letsencrypt" && t.canon.key.startsWith("letsencrypt"))),
      ),
  );
  const risingNames = dailyShown
    .filter((t) => t.status === "rising" || t.status === "new")
    .map((t) => t.canon.name);
  const fallingNames = dailyShown
    .filter((t) => t.status === "falling")
    .map((t) => t.canon.name);
  const insufficient =
    daily != null && !daily.prevValid && daily.recordedDays < 8;

  return (
    <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
      <SectionTitle sub="依異常分類看事件發生次數的走向：哪種異常在上升、下降或新出現。刪除封數只在今日摘要，不作為趨勢指標；例行噪音與真正異常分開看。兩信箱的新進郵件總數列在本節最後，作為次要統計。">
        事件趨勢（依分類）
      </SectionTitle>
      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-3">
        <Segmented
          label="資料來源"
          value={source}
          onChange={setSource}
          options={[
            { value: "daily", label: "每日實際紀錄" },
            { value: "historical", label: "歷史現存回填" },
          ]}
        />
        <Segmented
          label="期間"
          value={days}
          onChange={setDays}
          options={[
            { value: 30, label: "30 天" },
            { value: 90, label: "90 天" },
            { value: 180, label: "180 天" },
          ]}
        />
        <Segmented
          label="類別"
          value={kindFilter}
          onChange={setKindFilter}
          options={[
            { value: "anomaly", label: "異常事件" },
            { value: "noise", label: "例行噪音" },
            { value: "all", label: "全部" },
          ]}
        />
      </div>

      {source === "daily" ? (
        !daily ? (
          <p className="text-sm text-[var(--dim)]">尚無每日整理紀錄，趨勢會在第一次整理寫入後出現。</p>
        ) : (
          <div className="space-y-5">
            {insufficient ? (
              <div className="rounded-[var(--radius)] bg-[var(--amber-bg)] p-3 text-sm leading-relaxed text-[var(--text)]">
                <span className="font-bold">資料不足，尚無法判斷上升／下降。</span>
                目前只有 {daily.recordedDays} 天實際紀錄（{daily.earliestRecorded} ～{" "}
                {daily.anchor}），不足以和前一個等長期間比較。以下列出各分類這段期間的事件數；
                標「新出現」的是先前紀錄日未出現、本期才出現的異常。累積更多天後，
                這裡會依上升幅度排序，上升中的異常置頂。
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-[var(--text)]">
                {risingNames.length ? (
                  <>
                    <span className="font-bold" style={{ color: "var(--red)" }}>
                      上升／新出現：{risingNames.join("、")}
                    </span>
                    {"；"}
                  </>
                ) : (
                  "目前沒有上升或新出現的分類；"
                )}
                {fallingNames.length
                  ? `下降：${fallingNames.join("、")}。`
                  : "沒有明顯下降的分類。"}
              </p>
            )}
            <p className="num text-sm text-[var(--dim)]">
              {daily.start} ～ {daily.anchor}，期間內有 {daily.recordedDays} 天紀錄。
              每類顯示{daily.grain}（空白格＝該日未記錄，不是 0）與本期事件數，
              並與前一個等長期間比較增減。
            </p>
            {dailyShown.length ? (
              <ul className="space-y-2">
                {dailyShown.map((t) => (
                  <CategoryTrendRow
                    key={t.canon.key}
                    trend={t}
                    days={days}
                    prevValid={daily.prevValid}
                    prevRecordedDays={daily.prevRecordedDays}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--dim)]">
                期間內沒有{kindFilter === "noise" ? "例行噪音" : "異常事件"}分類紀錄。
              </p>
            )}
            {daily.unsplitResourceDates.length ? (
              <p className="rounded-[var(--radius)] bg-[var(--amber-bg)] p-3 text-sm leading-relaxed text-[var(--text)]">
                注意：{daily.unsplitResourceDates.join("、")} 的 babyxkimo／98goto
                分類中包含資源用量／swap 信，舊紀錄未拆分，
                所以「資源用量超額」的實際事件數高於上表顯示。
                之後每日紀錄把資源用量／swap 與 babyxkimo 例行信分開記錄，
                才看得出資源異常的走勢。
              </p>
            ) : null}
            {dailyUnseen.length ? (
              <p className="text-sm leading-relaxed text-[var(--dim)]">
                期間分類紀錄中未出現：
                {dailyUnseen.map((k) => k.name).join("、")}。
              </p>
            ) : null}
            {daily.anyEstimated ? (
              <p className="text-sm leading-relaxed text-[var(--dim)]">
                標「含推估」的分類，原始紀錄未填事件數（event_count），
                以刪除封數＋保留封數推估事件次數；之後每日紀錄填入 event_count 後即為實際次數。
              </p>
            ) : null}
            <div>
              <h3 className="mb-2 font-semibold text-[var(--text)]">重複出現的主機／事件（保留與重要）</h3>
              {daily.topEvents.length ? (
                <ul className="divide-y divide-[var(--border)]">
                  {daily.topEvents.map((e) => (
                    <li key={`${e.host ?? e.title}`} className="num flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
                      <span className="font-medium text-[var(--text)]">
                        {e.host ?? e.title}
                        {e.host ? <span className="ml-2 font-normal text-[var(--dim)]">{e.title}</span> : null}
                      </span>
                      <span className="text-[var(--dim)]">
                        出現 {e.count} 天 · 首次 {e.first} · 最近 {e.last}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--dim)]">期間內沒有保留或重要事件紀錄。</p>
              )}
            </div>
          </div>
        )
      ) : !snapshot || !histWindow ? (
        <div className="rounded-[var(--radius)] bg-[var(--surface-alt)] p-4 text-sm leading-relaxed text-[var(--dim)]">
          <p className="font-semibold text-[var(--text)]">尚未回填歷史現存紀錄</p>
          <p className="mt-1">
            這裡會顯示過去 {days} 天信箱裡還留著的信件，依分類看現存封數與速率變化。
            Muse 搜尋信箱後以 upsert_historical_snapshot 寫入；過去已刪除的信不在其中，
            所以現存封數不能當作完整發生次數，也不與每日實際紀錄混算。
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-[var(--radius)] bg-[var(--amber-bg)] p-3 text-sm leading-relaxed text-[var(--text)]">
            <span className="font-semibold">現存封數，不是發生次數。</span>
            截至 {snapshot.as_of_date} 搜尋時，過去 {days} 天仍留在信箱的信共{" "}
            <span className="num font-bold">{fmt(histWindow.total_existing)} 封</span>；
            過去整理時已刪除的信不在其中，以下依分類的現存速率只能輔助判斷，
            不與每日實際紀錄混算。
            {snapshot.coverage_start || snapshot.coverage_end
              ? ` 涵蓋範圍：${snapshot.coverage_start ?? "—"} ～ ${snapshot.coverage_end ?? "—"}。`
              : ""}
          </div>
          {histShown.length ? (
            <ul className="space-y-2">
              {histShown.map((t) => (
                <li
                  key={t.canon.key}
                  className="rounded-[var(--radius)] p-3 sm:p-4"
                  style={{
                    background:
                      t.canon.kind === "anomaly" &&
                      (t.status === "new" || t.status === "rising")
                        ? "var(--red-bg)"
                        : "var(--surface-alt)",
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-[var(--text)]">{t.canon.name}</h4>
                      <StatusBadge
                        status={t.status}
                        label={
                          t.status === "new"
                            ? "近期才有現存"
                            : t.status === "rising"
                              ? "現存增加"
                              : t.status === "falling"
                                ? "現存減少"
                                : t.status === "flat"
                                  ? "現存持平"
                                  : "無前段可比"
                        }
                      />
                      {t.canon.kind === "noise" ? (
                        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--dim)]">
                          例行噪音
                        </span>
                      ) : null}
                    </div>
                    <p className="num text-sm text-[var(--dim)]">
                      近 {days} 天現存{" "}
                      <span className="text-2xl font-bold leading-none text-[var(--text)]">
                        {fmt(t.count)}
                      </span>{" "}
                      封
                    </p>
                  </div>
                  {t.monthly.length > 1 ? (
                    <div className="mt-2">
                      <Sparkline
                        points={t.monthly}
                        status={t.status}
                        label={`${t.canon.name}逐月現存封數`}
                      />
                    </div>
                  ) : null}
                  <p className="num mt-1 text-sm leading-relaxed text-[var(--dim)]">
                    逐月現存封數如上；{t.compareText}（不含已刪信）。
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--dim)]">
              期間內沒有{kindFilter === "noise" ? "例行噪音" : "異常事件"}的現存紀錄。
            </p>
          )}
          {histUnseen.length ? (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              近 {days} 天無現存紀錄：{histUnseen.map((k) => k.name).join("、")}。
            </p>
          ) : null}
          {histWindow.change_note ? (
            <p className="text-sm text-[var(--text)]">{histWindow.change_note}</p>
          ) : null}
          <div>
            <h3 className="mb-2 font-semibold text-[var(--text)]">主要重複主機／網域／事件</h3>
            {histWindow.top_events.length ? (
              <ul className="divide-y divide-[var(--border)]">
                {[...histWindow.top_events]
                  .sort((a, b) => b.count - a.count)
                  .map((e) => (
                    <li key={e.event_key} className="num flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
                      <span className="font-medium text-[var(--text)]">
                        {e.host_or_domain ?? e.event_key}
                        {e.host_or_domain ? (
                          <span className="ml-2 font-normal text-[var(--dim)]">{e.event_key}</span>
                        ) : null}
                        {e.category ? (
                          <span className="ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs text-[var(--dim)]">
                            {e.category}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-[var(--dim)]">
                        現存 {fmt(e.count)} 封 · 首次 {e.first_seen ?? "—"} · 最近 {e.last_seen ?? "—"}
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--dim)]">快照中沒有主要事件資料。</p>
            )}
          </div>
          {snapshot.search_scope ? (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              <span className="font-semibold text-[var(--text)]">搜尋範圍：</span>
              {snapshot.search_scope}
            </p>
          ) : null}
          {snapshot.limitations ? (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              <span className="font-semibold text-[var(--text)]">限制說明：</span>
              {snapshot.limitations}
            </p>
          ) : null}
        </div>
      )}
      <IncomingTrendSection runs={runs} days={days} />
    </section>
  );
}

const RULES = [
  "babyxkimo／98goto：摘要完就刪，不保留。",
  "同樣事件持續發生：只留第一次與最後一次，中間刪除。",
  "Plesk opinion survey：一律刪除。",
  "DMARC report：只有重大事件才保留，其他摘要完就刪。",
  "mori-help 客戶信：只彙整，不隨意刪除。",
];

export function App() {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get_dashboard({}),
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const data = query.data;
  const runs = data?.daily_runs ?? [];
  const snapshot = data?.historical_snapshots[0] ?? null;
  const run = runs.find((r) => r.date === selectedDate) ?? runs[0] ?? null;
  const incoming = useMemo(() => incomingByDate(runs), [runs]);
  const runIncoming = run ? incoming.get(run.date) : undefined;
  const todayKey = toKey(new Date());
  const isToday = run?.date === todayKey;

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-5xl px-4 pb-10 pt-4 sm:px-6">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--text)]">
              {run ? (isToday ? "今日摘要" : "最近一次整理") : "信箱整理摘要"}
            </h1>
            <p className="num mt-1 text-sm text-[var(--dim)]">
              {run ? fullDate(run.date) : "尚無整理紀錄"}
              {" · "}最後更新：{stamp(data?.last_updated_at ?? null)}
            </p>
            {data ? (
              <p className="num mt-0.5 text-sm text-[var(--dim)]">
                每日紀錄涵蓋：
                {data.coverage.daily_count
                  ? `${data.coverage.daily_first_date} ～ ${data.coverage.daily_last_date}（${data.coverage.daily_count} 天）`
                  : "尚無"}
                {" · "}歷史回填：
                {data.coverage.historical_as_of
                  ? `截至 ${data.coverage.historical_as_of}`
                  : "尚未回填"}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            className="rounded-full bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--navy)] disabled:opacity-50"
          >
            {query.isFetching ? "更新中…" : "重新整理"}
          </button>
        </header>

        {query.isPending ? (
          <p className="py-16 text-center text-[var(--dim)]">載入中…</p>
        ) : query.isError ? (
          <div className="rounded-[var(--radius)] bg-[var(--surface)] p-5 text-center">
            <p className="font-semibold text-[var(--text)]">資料載入失敗</p>
            <p className="mt-1 text-sm text-[var(--dim)]">請按「重新整理」再試一次。</p>
          </div>
        ) : !run && !snapshot ? (
          <div className="rounded-[var(--radius)] bg-[var(--surface)] p-6 text-center">
            <p className="text-lg font-bold text-[var(--text)]">還沒有任何紀錄</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--dim)]">
              每天整理完 sysnotify 與 mori-help 後，Muse 會把當日摘要寫入這裡；
              歷史現存回填完成後，30／90／180 天趨勢也會一併顯示。
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {run ? (
              <>
                {run.summary ? (
                  <p className="rounded-[var(--radius)] bg-[var(--navy)] p-4 leading-relaxed text-white">
                    {run.summary}
                  </p>
                ) : null}

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatTile
                    label="sysnotify 已刪除"
                    value={fmt(run.sysnotify.deleted_total)}
                    sub={`處理前 ${fmt(run.sysnotify.before_total)} 封 · 未讀 ${fmt(run.sysnotify.before_unread)}`}
                    tone="teal"
                  />
                  <StatTile
                    label="處理後剩餘"
                    value={fmt(run.sysnotify.after_total)}
                    sub={`未讀 ${fmt(run.sysnotify.after_unread)}${run.sysnotify.incoming_during ? ` · 處理期間新進 ${fmt(run.sysnotify.incoming_during)} 封` : ""}`}
                    tone="navy"
                  />
                  <StatTile
                    label="mori-help 新客戶信"
                    value={fmt(run.mori_help.new_customer_count)}
                    sub={`信箱共 ${fmt(run.mori_help.total)} 封 · 未讀 ${fmt(run.mori_help.unread)}`}
                    tone="navy"
                  />
                  <StatTile
                    label="保留待決事項"
                    value={fmt(run.sysnotify.retained_items.length)}
                    sub={run.sysnotify.retained_items.length ? "見下方清單" : "無待決事項"}
                    tone="amber"
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
                    <SectionTitle sub="依分類的刪除封數">刪除分類</SectionTitle>
                    <CategoryChart
                      data={[...run.sysnotify.categories]
                        .sort((a, b) => b.deleted_count - a.deleted_count)
                        .map((c) => ({ name: c.category, value: c.deleted_count }))}
                      valueLabel="刪除"
                    />
                    <ul className="num mt-2 space-y-1 text-sm text-[var(--dim)]">
                      {run.sysnotify.categories
                        .filter((c) => c.note || c.event_count != null || c.kept_count != null)
                        .map((c) => (
                          <li key={c.category}>
                            {c.category}
                            {c.event_count != null ? `：事件 ${fmt(c.event_count)} 封` : ""}
                            {c.kept_count != null ? `，保留 ${fmt(c.kept_count)} 封` : ""}
                            {c.note ? `。${c.note}` : ""}
                          </li>
                        ))}
                    </ul>
                    <p className="num mt-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
                      sysnotify 當日新進總數：
                      <span className="font-semibold text-[var(--text)]">
                        {incomingText(runIncoming?.sysnotify)}
                      </span>
                      （自上次整理後至本次整理完成，所有寄件者合計）
                    </p>
                  </section>

                  <section
                    className="rounded-[var(--radius)] p-4 sm:p-5"
                    style={{ background: "var(--amber-bg)" }}
                  >
                    <SectionTitle sub="保留下來、需要你決定或追蹤的事項">保留待決</SectionTitle>
                    <ItemList items={run.sysnotify.retained_items} empty="沒有保留待決事項。" />
                  </section>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
                    <SectionTitle>重要事件</SectionTitle>
                    <ItemList items={run.sysnotify.important_events} empty="沒有重要事件。" />
                  </section>

                  <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
                    <SectionTitle
                      sub={
                        run.mori_help.latest_date
                          ? `最新一封：${run.mori_help.latest_date}`
                          : undefined
                      }
                    >
                      mori-help 客服信箱
                    </SectionTitle>
                    <p className="num text-sm leading-relaxed text-[var(--text)]">
                      {run.mori_help.summary ||
                        `新客戶信 ${fmt(run.mori_help.new_customer_count)} 封。`}
                    </p>
                    <p className="num mt-2 text-sm text-[var(--dim)]">
                      mori-help 當日新進總數：
                      <span className="font-semibold text-[var(--text)]">
                        {incomingText(runIncoming?.moriHelp)}
                      </span>
                      （含客戶、廠商與通知信；其中新客戶信{" "}
                      {fmt(run.mori_help.new_customer_count)} 封）
                    </p>
                    {run.mori_help.items.length ? (
                      <ul className="mt-3 divide-y divide-[var(--border)]">
                        {run.mori_help.items.map((it, i) => (
                          <li key={`${it.title}-${i}`} className="py-2.5 first:pt-0 last:pb-0">
                            <p className="font-semibold text-[var(--text)]">{it.title}</p>
                            {it.detail ? (
                              <p className="mt-0.5 text-sm text-[var(--dim)]">{it.detail}</p>
                            ) : null}
                            {it.date ? (
                              <p className="num mt-0.5 text-xs text-[var(--dim)]">{it.date}</p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                </div>

                {run.notes || run.source_note ? (
                  <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
                    <SectionTitle>備註</SectionTitle>
                    {run.notes ? (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text)]">
                        {run.notes}
                      </p>
                    ) : null}
                    {run.source_note ? (
                      <p className="mt-2 text-sm text-[var(--dim)]">{run.source_note}</p>
                    ) : null}
                  </section>
                ) : null}
              </>
            ) : null}

            <Trends runs={runs} snapshot={snapshot} />

            {runs.length > 1 ? (
              <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
                <SectionTitle sub="點選日期查看該日摘要；新進為當日新進總數（推算者已標明）">每日整理紀錄</SectionTitle>
                <ul className="divide-y divide-[var(--border)]">
                  {runs.map((r) => (
                    <li key={r.date}>
                      <button
                        type="button"
                        onClick={() => setSelectedDate(r.date)}
                        aria-pressed={run?.date === r.date}
                        className="num flex w-full flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-left text-sm"
                      >
                        <span
                          className="font-semibold"
                          style={{ color: run?.date === r.date ? "var(--accent)" : "var(--text)" }}
                        >
                          {r.date}
                          {r.date === todayKey ? "（今日）" : ""}
                        </span>
                        <span className="text-[var(--dim)]">
                          刪除 {fmt(r.sysnotify.deleted_total)} · 剩 {fmt(r.sysnotify.after_total)}
                          （未讀 {fmt(r.sysnotify.after_unread)}）· 新進 sysnotify{" "}
                          {incomingText(incoming.get(r.date)?.sysnotify)}／mori-help{" "}
                          {incomingText(incoming.get(r.date)?.moriHelp)} · mori-help 新客戶信{" "}
                          {fmt(r.mori_help.new_customer_count)} · 待決{" "}
                          {r.sysnotify.retained_items.length}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="rounded-[var(--radius)] bg-[var(--surface)] p-4 sm:p-5">
              <SectionTitle>目前處理規則</SectionTitle>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--text)]">
                {RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                資料來源：每日整理完成後由 Muse 寫入當日實際紀錄（含兩信箱當日新進總數）；
                歷史趨勢另以信箱現存信件回填，已刪除信不在現存數字中，兩者分開顯示。
                新進總數的舊紀錄未填時以信箱總數變化推算，並標明「推算」。
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
