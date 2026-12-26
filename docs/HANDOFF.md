# 專案交接（off-duty-slip · 今日免責單）

> 最後更新：2026-12-26｜目前版本：`v002 · Beta`

## 目標與使用情境
復古凸版熱感應小票機，專為不想被「連續天數」與說教雞湯綁架的人設計。
- **今日免責**：寫下 1～3 件今天放棄或沒做到的事，長按朱紅印章（約 0.62s，支援觸控／滑鼠／鍵盤）伴隨細微走紙聲吐出紙條，只靜靜印一句「今天就到這裡」。
- **今日小證據**：記下 1～3 件微不足道的小事（如準時吃了飯），印出帶日期編號的鋸齒票根。
- **共通特性**：絕不計算連續天數、零上傳本機保存、支援撕紙音效與鋸齒下落動畫、支援匯出乾淨 2x PNG、支援「關頁自動清空」選項、零外部執行期 CDN、完整離線單檔 `offline.html`。

## 使用者已確認的偏好、專案例外及原因
- 由總控對話全權授權自主設計、實作、驗收、本機提交、發布 GitHub Pages、送入公開目錄投遞箱並收尾。
- 首版標記 `v001 · Beta`，現行版本為 `v002 · Beta`（`version.js` 為 `const RELEASE = 'v002';`，頁首顯示 `v002 · Beta by TaiOne`）。
- 嚴守 `TASTE.md`：暖米灰手作紙本低彩度質感、朱紅 `#b33b2e`／苔墨 `#314b46` 雙色節制點綴、無 emoji 主介面圖示、無廉價雞湯與說教、手機單手拇指友善（主按鈕 ≥ 76px 高、所有控制項 ≥ 44px）、分享鈕（R053）收於「？」說明頁頂端（僅分享空白網址）。
- 語系：`zh-TW` 與 `en` 為完整精雕文案，其餘 16 語系同步補齊完整系統說明／安裝／更新／歷史版本外殼及對應介面鍵值（共 18 語系）。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js`：主頁面、紙感與鋸齒視覺、雙模式狀態機、長按蓋章、Web Audio 走紙／撕紙合成音效、2x Canvas PNG 匯出與錯誤逃生出口。
- `locales.js`：18 語系字典與 `detectLanguage`（`?lang=` > 手動選單 > `navigator.languages[0]` > `en`）。
- `version.js`：`const RELEASE = 'v002';`（版本唯一來源）。
- `sw.js` / `site.js` / `download.js` / `versions.js`：獨立瀏覽器／主畫面雙快取隔離（含 R037 `from=webApps` 入口辨識）、GoatCounter 線上匿名瀏覽統計（`/off-duty-slip/`）、`Ctrl/⌘+S` 離線下載與歷史版本按需載入。
- 資料保存：僅用 `localStorage.getItem` / `setItem` / `removeItem`（全包 `try/catch`、`schemaVersion: 1`），鍵為 `off-duty-slip:state:v1` 與 `off-duty-slip:lang`；開啟「關頁自動清空」後僅將內容留在記憶體，關閉／重載即清空。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `offline.html`（內含 CSS、JS、`LICENSE` 與版本，零外部請求；僅保留 `moreApps` 與 `feedback` 精確白名單外部連結）。
- `node tools/icons.mjs` 以純 Node `zlib` 產生暖米鋸齒小票＋朱紅方印 PNG 圖示（180/192/512px）。
- 授權：MIT License，著作權 `© 2026 TaiOne`。詳見 [RIGHTS.md](RIGHTS.md)。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-26（`v002 · Beta`）：依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 全量修繕：
  1. **Canvas PNG 英文斷詞與 RTL 鏡像排版**：重寫 `wrapCanvasText()` 優先於空白／連字號斷詞（超寬長字與 CJK 自動退回逐字拆行），`exportSlipPng()` 偵測 `dir="rtl"` 鏡像翻轉 kicker、日期／編號、項目列、結語與印章座標。
  2. **流程接實與 R098/R099/R100 基準**：`#newSlipBtn` 改為收合當前紙條回待機托盤並聚焦 `#item1`；`#clearSessionBtn` 改為 4.5 秒 Top Layer Popover Toast 附「復原（Undo）」鍵（18 語系同步補齊 `undo`、`restoredNotice`、`enterToStampHint`）；`.session-chip` 補上 6px 朱紅／苔墨模式色點並升級至 44px 熱區；未撕紙時亦顯示低調線框「存成 PNG」，點擊自動補完撕紙動畫與音效再匯出。
  3. **80/20 減法與鍵盤流**：消除主頁與「？」設定雙胞胎（主頁僅留音效開關與精簡隱私行，「關頁自動清空」專留「？」偏好設定）；移除 `#stampBtn` 冗餘 SVG 圓環進度條僅保留底層橫向推進；補齊 `off-duty` 模式末欄按 `Enter` 導向 `#stampBtn` 與輕提示。
  4. **重建與驗收**：版號升至 `v002`，執行 `node tools/offline.mjs` 重建 `offline.html`，通過 `tools/verify.mjs`（19/19 PASS）、`stability-lint.mjs`（0 error / 0 warn）與 `stability-smoke.mjs`（5/5 gates PASS）。
- 2026-12-25：以 `webapp-kit` 最新範本與 `TASTE.md` v1 初始化 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md`。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **本機測試清單（`catalog.local`）**：已於 2026-12-25 執行 `node ../webapp-kit/tools/catalog.mjs --add off-duty-slip "今日免責單"` 完成登記。
- **GitHub 公開目錄投遞箱（`directory_queue`）**：已透過 `publish-app.mjs off-duty-slip --sync --queue` 入列（`id: 55`，`status: pending`，`version: v001`），待 `webApps` 專屬窗口以 `directory-queue.mjs flush` 合併上架並同步驗收。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node ../webapp-kit/tools/stability-lint.mjs off-duty-slip
node ../webapp-kit/tools/stability-smoke.mjs off-duty-slip
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/off-duty-slip`（公開，`has_pages: true`，英文 About 與 homepage 已設）
- 分支：`main`（首版交付提交 `6d1c25250899f069d78dd0862c6f2b970cacbf71`；Pages 來源：`main` / `/`）
- GitHub Pages：`status: built`、`error: null`、`https_enforced: true`（2026-12-25T12:13:28Z，已由 `gh api` 確認遠端 `version.js` 為 `const RELEASE = 'v001';`）
- 正式網址：`https://peterkuo.github.io/off-duty-slip/`

## 如何查核線上版本與本機待發布內容
- 發布後執行 `node tools/smoke.mjs --url https://peterkuo.github.io/off-duty-slip/` 核對首頁、`version.js`、`offline.html` 皆為 HTTP 200 且版號為 `v001`。

## 統計、搜尋驗證及索引狀態
- GoatCounter：正式站 `https://peterkuo.github.io/off-duty-slip/` 線上瀏覽計數端點 `https://taione.goatcounter.com/count?p=/off-duty-slip/`（僅程式載入與模擬驗證，實際後台入帳未查詢）。
- 意見箱連結：`https://peterkuo.github.io/webApps/feedback/?app=off-duty-slip&v=v001&lang=<lang>`（置於「？」底部）。

## 已測項目與結果、實機待測項目
- ✅ `node --test tools/verify.mjs`：19/19 PASS（18 語系完整度、手動／瀏覽器雙快取與 `from=webApps`、離線單檔一致性與白名單、歷史版本隔離、GoatCounter 隱私隔離、零連續天數與封存相容儲存檢查、無孤兒互動控件）。
- ✅ `node ../webapp-kit/tools/stability-lint.mjs off-duty-slip`：0 error(s), 0 warn(s)。
- ✅ `node ../webapp-kit/tools/stability-smoke.mjs off-duty-slip`：5/5 gates PASS（clean-load / corrupt-storage / 3 viewports overflow / offline-mode / rapid-clicks）。
- ✅ 無頭 Chromium E2E（桌面 `1280×800` 與手機 `390×844`）：`zh-TW`/`en`/`de`/`ar` RTL 零溢位、短按提示＋長按 0.62s 蓋上朱紅「今日免責」印章、撕紙鋸齒邊緣與微傾落地、2x PNG 匯出、「今日小證據」日期編號票根與重整還原、「關頁自動清空」立即清除且重整空白、「？」彈窗頂端 R053 分享鈕、`moreApps`/`feedback` 連結、`Esc` 關閉、`file://offline.html` 獨立操作，0 console/pageerror。
- ✅ 視覺檢視：桌面撕紙後鋸齒邊緣、朱紅方印、雙欄比例、印章圖示、`icons/app-192.png` 皆對齊 `TASTE.md`。
- ⚠️ 線上 HTTP 實測（待補驗）：透過 `gh api` 已確認 Pages `built` 與遠端 `version.js` 為 `v001`，但本機執行環境目前對整個 `peterkuo.github.io` 網域（含 `/off-duty-slip/` 與 `/webApps/`）皆連線逾時（`curl` exit 28），尚未取得線上 HTTP 200／`smoke.mjs --url` 結果。待網路可達後補跑 `node tools/smoke.mjs --url https://peterkuo.github.io/off-duty-slip/`。
- **實機待測項目**：iPhone/iPad Safari 加入主畫面、頂端模糊區留白、長按觸感震動與靜音鍵下音效表現、Android Chrome 安裝與 PNG 下載、鍵盤彈起捲動與 RTL 實際閱讀手感。

## 已知限制與下一步
- 目前為 `v001 · Beta` 試作首版，轉正（移除 `Beta`）前需先依 `webapp-kit/docs/PERSONA-QA.md` 通過 5 角色黑盒假人驗貨並補齊實機驗收。
- 其他 16 語系的細部潤飾可於轉正階段微調（目前 `zh-TW` 與 `en` 已達出版級自然語氣）。
- `.github/workflows/verify.yml` 因目前 `gh` OAuth token 尚未具備 `workflow` scope 而未推送，待權限補齊後可自 `../webapp-kit/template/.github/workflows/verify.yml` 補回。
