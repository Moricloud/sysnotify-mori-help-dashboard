import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { Glance, WidgetFrame } from "./widget-kit";
import { widgetId } from "./spaceTarget";

export function Widget() {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get_dashboard({}),
  });
  const run = query.data?.daily_runs[0] ?? null;

  return (
    <WidgetFrame>
      <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
        {query.isPending ? (
          <Glance label="信箱整理" value="–" caption="載入中…" />
        ) : !run ? (
          <Glance label="信箱整理" value="–" caption="尚無整理紀錄" />
        ) : (
          <Glance
            label={`${run.date.slice(5).replace("-", "/")} 已刪除`}
            value={run.sysnotify.deleted_total}
            unit="封"
            caption={`剩 ${run.sysnotify.after_total ?? "—"} · 未讀 ${run.sysnotify.after_unread ?? "—"}`}
            note={`待決 ${run.sysnotify.retained_items.length} 件 · 新客戶信 ${run.mori_help.new_customer_count} 封`}
            rows={run.sysnotify.categories
              .slice()
              .sort((a, b) => b.deleted_count - a.deleted_count)
              .slice(0, 4)
              .map((c) => ({
                id: c.category,
                title: c.category,
                detail: `${c.deleted_count} 封`,
              }))}
          />
        )}
      </div>
    </WidgetFrame>
  );
}
