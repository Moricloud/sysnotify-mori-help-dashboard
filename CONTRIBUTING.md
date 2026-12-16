# 貢獻與版本管理慣例

本 repo 依 Tracy 2026-12-16 指示，遵照一般 source code 管理慣例。所有修改（含 Muse agent 執行的修改）都必須遵守：

## 1. 先發 issue 再追蹤

- 任何功能修改、bug 修正、文件或流程變更，動手前先建 issue，寫清楚背景與原因、工作項目、驗收方式。
- commit 與 PR 必須引用對應 issue 編號（例如 `Fixes #3` 或 `Refs #3`）。
- 完成後在 issue 留言說明結果（附 commit/PR 連結），確認驗收後關閉；未完成不要關。

## 2. commit / PR 寫清楚原因

- commit message 說明「為什麼改」（why），不只「改了什麼」（what）。格式建議：

  ```
  <type>: <一句話摘要> (Fixes #n)

  原因：<為什麼需要這次修改、解決什麼問題>
  變更：<主要改動範圍>
  ```

- type 常用：`feat`、`fix`、`docs`、`ci`、`chore`、`refactor`。
- PR 描述比照辦理：背景與原因、變更內容、驗證方式、關聯 issue。

## 3. 資料與密鑰不進 repo

- 儀表板資料庫（`app.db*`，含真實郵件紀錄）、build 產物、`node_modules`、audit 報告一律不 commit。
- 密碼、token、API key 不得寫入任何檔案；上傳前先做 secret 掃描。

## 4. CI/CD 現況與限制

- 本 repo 只是 source 版本管理，push 不會自動部署到 Muse Space（部署流程見 README「部署架構與流程」）。
- 最小 GitHub Actions 檢查（JSON 設定檔有效性、禁止資料庫/密鑰檔進 repo）已撰寫但尚未進 repo：Muse GitHub App 無 workflows 權限，push 被 403 拒絕，待組織核准該權限後依 CI/CD issue 補上。完整的 lint/typecheck/build CI 尚未建立，原因是 `@hatch/space-sdk` 目前是 Muse 環境本機 `file:` 依賴，GitHub runner 無法安裝；待 SDK 可由 registry 取得或 vendoring 後再補，屆時先建 issue 追蹤。
- CI workflow 本身的修改同樣先 issue、commit 引用 issue。

## 5. 同步方向

- 儀表板的正式修改在 Muse 環境以 Space 建置流程完成並驗證，之後再把 source 同步 commit 回本 repo；不要直接改 repo 期望它自動部署。
- 若在 repo 端先改了 source，必須另外在 Muse 環境套用並驗證，兩邊保持一致後在 issue 註明。
