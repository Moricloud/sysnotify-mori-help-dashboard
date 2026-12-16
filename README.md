# sysnotify 與 mori-help 儀表板

維運通知信箱（sysnotify）與客服信箱（mori-help）的每日整理儀表板：呈現當日摘要、刪除/保留統計、事件分類趨勢（30/90/180 天），以及當天新進郵件總數量（次要統計，列入趨勢）。

## 用途與功能

- 每日整理結果一覽：兩信箱當日新進總數、刪除封數、保留待處理事項。
- 事件趨勢依異常類型統計（哪種異常在上升/下降），不只看刪除總量。
- 歷史紀錄逐日查詢，含新進郵件總數趨勢。
- 資料由每日排程整理郵件後寫入，儀表板本身不直接讀信箱。

## 部署架構與流程（現況）

誠實區分現況與尚未建立的部分：**目前沒有自動部署，也沒有完整的 CI/CD pipeline。** GitHub repo 只是 source 版本管理，push 不會部署任何東西。

### 現況架構

- 儀表板是 **Muse Space（fullstack web artifact）**，部署與運行都在 Muse 環境：React client + server actions + SQLite（Drizzle schema/migrations），資料存在 Space 自己的資料庫，不進 repo。
- **程式修改流程**：在 Muse 環境透過 Space 建置流程（`artifact.edit`）修改 source、建置並驗證後上線；驗證完成再把 source 同步 commit 回本 repo 做版本管理（先 issue、commit 寫原因並引用 issue）。
- **資料更新流程**：每日排程（cron）在 Muse 環境整理郵件後，呼叫 Space 的寫入 action（upsert 每日紀錄）更新儀表板資料；這條流程不經過 GitHub。
- 本 repo 的角色：保存 source 歷史、issue 追蹤、文件與 CI 設定；不是部署來源。

### CI 現況

- 最小 GitHub Actions workflow（驗證 JSON 設定檔有效性、禁止資料庫/密鑰檔進 repo）已撰寫，但**尚未進 repo**：Muse GitHub App 目前沒有 workflows 權限，push `.github/workflows/ci.yml` 被 GitHub 以 403 拒絕。待 Tracy 在組織 App 安裝設定核准 workflows 權限後，再依 #2 補上。
- **尚未建立** lint/typecheck/build CI。原因：`package.json` 的 `@hatch/space-sdk` 是 Muse 環境本機 `file:` 路徑依賴，GitHub runner 上不存在，`bun install` 會失敗，硬加只會得到永遠紅燈的假 CI。

### 未來接完整 CI/CD 需要什麼

1. `@hatch/space-sdk` 能由 GitHub runner 取得（發布到 npm/私有 registry，或把 SDK tarball vendoring 進 repo 並改相對路徑）。
2. workflow 加上 bun setup 與 cache，執行 `bun install`、`bun run typecheck`、`bun run build`。
3. 若要 CD（push 自動部署），需要 Muse Space 提供可由外部觸發的部署 API/CLI 與憑證管理；在那之前，部署維持 Muse 環境內的人工/agent 流程，repo 同步在後。
4. 以上每一項都先建 issue 追蹤，再以 PR/commit 引用 issue 實作。

## 目錄結構

```
client/          React 前端（src/App.tsx 為主畫面、Widget.tsx 為小工具檢視）
server/src/      server actions（資料讀寫 API）與 Drizzle schema
drizzle/         資料庫 migration SQL
space.json       Muse Space 設定（名稱、slug、runtime）
package.json     依賴與 scripts（typecheck/build，於 Muse 環境執行）
DATA-PLAN.md     資料模型規劃
AGENTS.md        Space 建置環境說明
CONTRIBUTING.md  版本管理慣例（先 issue、commit 寫原因、PR 引用 issue）
.github/         GitHub Actions workflow
```

## 本機開發說明

這是 Muse Space 的 source，正式建置與部署在 Muse 環境完成。在一般開發機上可以閱讀與修改 source，但因 `@hatch/space-sdk` 為本機 `file:` 依賴，`bun install` / `bun run build` 在 Muse 環境外無法直接跑通；不要把本機 build 產物 commit 進 repo。

## 版本管理慣例

修改先發 issue 追蹤，commit/PR 寫清楚原因並引用 issue，完成後留言說明並關閉 issue。詳見 [CONTRIBUTING.md](CONTRIBUTING.md)。
