# off-duty-slip 專案規則

此為獨立的 GitHub Pages 純靜態 Web App「今日免責單」（Off-Duty Slip）。開工前先讀相鄰 `../webapp-kit/AGENTS.md`、`../webapp-kit/docs/TASTE.md` 及其共用章節。無法存取時讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案使用繁體中文（台灣）溝通，公開網頁預設英文、`README.md` 與 About 用英文。

- 接手順序：`README.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先完整讀完第一層與第二層，絕不擅改真人原話與憲法）→ `docs/RIGHTS.md` → Git 狀態。嚴格專案隔離，不主動讀取其他 App 專案。
- 動手前取得專案鎖：`node ../webapp-kit/tools/lock.mjs acquire off-duty-slip <對話識別> "<摘要>" 120`。
- 版號規則：小寫 `v` 加至少三位十進位數字，首版標記 `v001 · Beta`；`version.js` 嚴格保持 `const RELEASE = 'v001';`（供 `sw.js`、`prepare-preview.mjs`、`history.mjs` 解析）。
- 驗收指令：`node --test tools/verify.mjs`、`node ../webapp-kit/tools/stability-lint.mjs off-duty-slip`、`node ../webapp-kit/tools/stability-smoke.mjs off-duty-slip`。
- 離線單檔：`node tools/offline.mjs` 產生 `offline.html`；只有 `https://peterkuo.github.io/webApps/` 與 `https://peterkuo.github.io/webApps/feedback/?...` 列入精確白名單。
- 存檔隔離：`localStorage` 僅使用 `getItem` / `setItem` / `removeItem` 並全包 `try/catch`，禁止使用 `sessionStorage`、`indexedDB`、`localStorage.clear()` 或 `Object.keys(localStorage)`（相容 `tools/history.mjs` 封存隔離）。
- 發布與公開目錄：遵循 `../webapp-kit/tools/gh-throttle.mjs` 建倉節流，推送並確認 Pages 上線後以 `node ../webapp-kit/tools/publish-app.mjs off-duty-slip --publish --auto-queue` 送入公開目錄投遞箱。

## 本專案特有原則

- 絕不計算連續天數（no streak）、不做統計圖表、不說教、不灌廉價雞湯。
- 雙模式：①「今日免責」長按蓋上朱紅「今日免責」印章，伴隨細微走紙與撕紙聲吐出紙條，只靜靜印一句「今天就到這裡」；②「今日小證據」記下 1–3 件小事印出帶日期編號的鋸齒票根。
- 零上傳隱私、支援乾淨 PNG 匯出與「關頁自動清空」選項。
- 分享按鈕（R053）置於「？」說明頁頂端，僅分享空白工具網址，絕不包含輸入文字。
