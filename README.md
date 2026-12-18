# 熱門新聞庫

**👉 [開啟網頁](https://unnn3ing-oss.github.io/hottopic/)**

把挑好的熱門新聞集中管理：原文連結、多版改標（左右滑動）、小編文、上次使用時間與次數；一鍵複製標題、留言與原文網址（先複製標題、再複製留言會自動記為已使用；留言附的網址就是新增時貼上的原文網址），貼網址自動帶入原始標題。另有「**參考模式**」：頂欄切換後，收集別人對某篇新聞發過的改標，可依「人」與「主題分類」快速回頭看。

**目前進度**：前端（GitHub Pages 網頁）、後端（Google Apps Script API）與登入閘道（Cloudflare Worker）程式都已完成並通過自動測試；剩下在你的 Google 與 Cloudflare 帳號部署、設定密碼（見下方「後端部署」「Cloudflare Worker 部署」）。

## 架構

```
手機／電腦瀏覽器
   │ 開啟 https://unnn3ing-oss.github.io/hottopic/（GitHub Pages，靜態網頁）
   │ ① POST {Worker}/login  {password}            → 取得 12 小時憑證
   │ ② POST {Worker}/api    {session, action, args}（text/plain 的 JSON）
   ▼
Cloudflare Worker（worker/index.js）── 驗憑證，加上 API_TOKEN ──▶ Apps Script Web App（doPost）
                                                                   ── 再驗 API_TOKEN ─┬▶ 私人 Google 試算表
                                                                                      └▶ 文章網頁（只為了抓標題）
```

瀏覽器只認識 Worker：Apps Script 的 `/exec` 網址與 `API_TOKEN` 都只存在 Worker 的 Secrets 裡。

| 路徑 | 內容 |
|---|---|
| `web/` | `index.html`、`app.css`、`app.js`（畫面與互動）、`api.js`（連線層）、`qpt.js`（送進小編工具箱）、`paging.js`（分頁純函式）、`favicon.svg`／`favicon-32.png`／`apple-touch-icon.png`（網頁圖示） |
| `apps-script/lib.js` | 網頁、Apps Script、測試共用的純函式（編號、網址檢查、文字整理、留言組合） |
| `apps-script/` 其餘 | `Code.gs`、`appsscript.json` 與標題抽取 |
| `worker/` | `index.js`（Cloudflare Worker：登入、憑證、轉送）、`package.json`（讓 Node 以 ES module 載入，只給測試用） |
| `scripts/` | `build-site.js`（輸出 `_site/`）、`scan-secrets.js`（機密掃描） |
| `test/` | 單元測試與 Playwright 冒煙測試（以記憶體假 API 取代真後端） |
| `docs/` | 規格、計畫、互動預覽、Apps Script 冒煙測試 |

規格：`docs/superpowers/specs/2026-10-11-hot-news-library-design.md`；實作計畫：`docs/superpowers/plans/2026-10-12-hot-news-library.md`。

## 一次性設定

### 發布網頁（前端已完成，可先做）

1. 把功能分支經 PR 併入 `main`（**併入 `main` 才算正式發布**；PR 只跑測試，不部署）。
2. GitHub repo → Settings → Pages → **Source 選「GitHub Actions」**。
3. `main` 收到推送後，`pages.yml` 會依序：測試 → 建置 `_site/`（十個檔）→ 部署。約 1–10 分鐘生效，網址 `https://unnn3ing-oss.github.io/hottopic/`。

### 後端部署（約 10 分鐘，一次性）

1. 建一份**私人** Google 試算表（空白即可，分頁程式會自動建立），網址中 `/d/` 與 `/edit` 之間那串就是 `SHEET_ID`。
2. 試算表 → 擴充功能 → Apps Script。專案設定勾「顯示 appsscript.json」，貼入 `apps-script/appsscript.json` 與 `apps-script/Code.gs`；再新增一個指令碼檔案（名稱 `lib`），貼入 `apps-script/lib.js`。
3. 專案設定 → 指令碼屬性：新增 `API_TOKEN`（至少 32 字元，產生方式見下）與 `SHEET_ID`。
4. 在編輯器選函式 `setup` → 執行，完成授權（試算表與對外連線）。執行記錄只會顯示屬性是否存在，不會印出內容。
5. 部署 → 新增部署作業 → 網頁應用程式：執行身分「我」、存取權「任何人」。複製 `/exec` 結尾的網址。
6. 把 `/exec` 網址與 `API_TOKEN` 帶到下一節，設定在 Cloudflare Worker 的 Secrets（**不要**貼進網頁）。

之後修改程式要「管理部署作業 → 編輯 → 新版本」才會生效（網址不變）。冒煙測試的做法見 `docs/apps-script-smoke-test.md`。

**到期日功能的升級注意**：「新聞」分頁新增第 9 欄「到期日」（文字 `YYYY-MM-DD`，空白＝永不到期）。舊試算表不用手動改，後端第一次讀取時會自動補上標題。這個版本的後端要「新版本」部署後，網頁填的「到期日」與「新增時已使用過」才會存進去；後端沒更新時，網頁會在儲存後提示「後端還沒更新」。到期當天（台北時間 00:00）起，文章從主列表與搜尋移到「已到期」；編輯時把到期日改成未來或清除，就會回到主列表。

**新增／編輯視窗**：欄位由上到下是分類、原始標題（新增時第一次貼網址會自動讀標題；沒抓到會冷卻 5 秒後自動再抓一次，仍失敗就不再自動抓，改按旁邊的「重新讀取」用目前網址重抓並覆蓋標題；抓取狀態顯示在標題下方的膠囊框）、原文網址、改標、小編文、使用狀態、到期日。「已使用過」的上次使用時間分成**日期**與**時間**兩個文字框（24 小時制）：日期可直接輸入 8 碼（例如 `20261219`），滿 8 碼轉成 `2026/12/19` 並自動跳到時間欄；時間可直接輸入 4 碼（例如 `2105`），滿 4 碼轉成 `21:05`（只到分鐘）；離開欄位也會轉。日期欄貼上 12 碼（`202612192105`）會自動拆到兩欄。「從未使用」的新聞在編輯時也能補記「已使用過」（記為使用 1 次）；已有使用紀錄的新聞不顯示這個區塊，之後用「標記已使用」累計。**這個版本的後端也要重新部署新版本**，否則編輯補記的使用紀錄不會存到（網頁會提示「後端還沒更新」）。

**標籤功能升級注意**：「新聞」分頁新增第 10 欄「標籤」（多個標籤以頓號 `、` 串起，例如 `動物、懶人包`；直接在試算表手動輸入時，空白、逗號、頓號都可當分隔）。舊試算表不用手動改，後端第一次讀取時會自動補上標題。**Apps Script 要「管理部署作業 → 編輯 → 新版本」才會生效**；後端沒更新時，新聞照樣存得進去，但網頁會提示「標籤沒有存到」。「參考」分頁也新增第 8 欄「標籤」（格式相同），同樣由後端第一次讀取時補上標題。

**參考模式升級注意**：試算表會自動多出第 4 個分頁「參考」（欄位：`id`、`分類`、`原始標題`、`原文連結`、`改標`、`參考誰`、`建立時間`），第一次使用參考模式時由後端建立，舊資料不受影響。後端新增 `listRefs`、`addRef`、`updateRef`、`deleteRef` 四個動作，**Apps Script 要「管理部署作業 → 編輯 → 新版本」才會生效**；Worker 會原樣轉送所有動作，不用重新部署。後端還沒更新時，切到參考模式會顯示「後端還沒更新，請重新部署」，新聞庫完全不受影響。

### Cloudflare Worker 部署（約 10 分鐘，一次性）

1. Cloudflare 儀表板 → Workers & Pages → Create → Worker，建立後 Edit code，把 `worker/index.js` 整份貼進去並 Deploy。
2. Worker → Settings → Variables and Secrets，新增：

   | 名稱 | 類型 | 內容 |
   |---|---|---|
   | `APP_PASSWORD` | Secret | 網頁登入密碼（至少 8 字元，**自己決定**，越長越安全） |
   | `API_TOKEN` | Secret | 抄 Apps Script 指令碼屬性裡現有的 `API_TOKEN`，**完全相同** |
   | `APPS_SCRIPT_URL` | Secret | 抄 Apps Script 現有的 `/exec` 網址 |

   只有這 3 個，其中只有密碼需要你想。`SESSION_SECRET`（憑證簽章金鑰，預設用 `API_TOKEN`）與 `ALLOWED_ORIGIN`（預設 `https://unnn3ing-oss.github.io`）都是選用，不用設。

3. 取得 Worker 網址（`https://〈名稱〉.〈帳號〉.workers.dev`），用 `curl` 驗證（請把 `W`、密碼換成自己的）：

   ```bash
   W=https://〈名稱〉.〈帳號〉.workers.dev
   curl -s -X POST "$W/login" -H 'Content-Type: text/plain' -d '{"password":"你的登入密碼"}'
   # 預期：{"ok":true,"data":{"session":"…","exp":…}}
   curl -s -X POST "$W/api" -H 'Content-Type: text/plain' -d '{"session":"上一步的 session","action":"ping","args":{}}'
   # 預期：{"ok":true,"data":{"pong":true}}
   ```

   `/api` 回 `server_error` 且訊息是「Worker 與後端的密碼設定不一致」，代表 Worker 的 `API_TOKEN` 與 Apps Script 的不同。
4. 驗證通過後，才把網頁的 PR 併入 `main`（併入後網站就改成新登入方式）；開網頁，在設定貼上 Worker 網址與登入密碼，按「登入」。

**防暴力猜密碼**：Worker 登入失敗會固定延遲約 1 秒再回應，但這**擋不了同時多線程猜**；登入密碼只要求 8 字元，所以**強烈建議啟用下面的限流**，並把密碼設成不易猜的組合（英數混合、避開生日與帳號名）。Worker 也支援選用的 Rate Limiting 綁定（綁定名稱 `LOGIN_LIMITER`，有綁定才會用，超過頻率回 `rate_limited`）。**這個綁定在免費方案是否可用、能不能在儀表板設定，我在撰寫時無法連上 Cloudflare 文件查證**；請到 Cloudflare 文件的「Workers → Bindings → Rate Limiting」自行確認，需要時用 `wrangler` 設定。沒有綁定時，只靠上述延遲與密碼強度，8 字元的密碼有被線上暴力猜中的風險；也可以改用較長的密碼來補強。

需要產生 48 字元隨機字串時（例如想換一組新的 `API_TOKEN`；在任一網頁的 Console 貼上，會自動複製）：

```js
copy(Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''))
```

## 日常使用

- 第一次開啟會跳出「設定」：貼上 Worker 網址與登入密碼，按「登入」。登入後 **12 小時內**不必重輸；到期後下一個操作會跳回登入畫面。
- 憑證預設只留在記憶體，重新整理要重新登入；勾「在這台裝置記住登入」才會把**憑證**（不是密碼）存進瀏覽器，到期時間不變。
- **參考模式**：頂欄標題旁的開關在「新聞庫」與「參考」之間切換（上次的模式會記在這台瀏覽器）。參考模式的一筆資料 = **一個人對一篇新聞的一個改標**：同一篇新聞可以收多個人的版本，卡片上會列出「同一篇其他人的改標」方便對照；同一個人對同一篇只能有一筆（重複時會提示「改為編輯這則」，已打的改標不會被覆蓋）。「同一篇」沿用新聞庫的編號規則（網址路徑裡最長的一串數字），最適合 TVBS 網址；其他網站若路徑含日期（例如 `/20261113/3012345.htm`），可能把不同文章誤判為同一篇。上方兩排篩選：「人」（全部＋每個人，依筆數排序）與「分類」（全部＋各主題），可同時使用。新增視窗欄位：分類、參考誰（可選可寫）、原始標題（貼網址自動抓）、原文網址、改標；沒有小編文、使用次數、到期日與「立即發布」。人名由資料推導，沒有管理頁，打錯要逐筆編輯。
- **本班預設人選**：參考模式新增時，本班第一次**成功儲存**的人會成為預設，之後新增自動預填；每篇仍可改人而不影響預設，要換預設就在新增視窗改填後按「設為本班預設」。交班點是台北時間 00:00、08:00、16:00，到點自動失效；只存在這台裝置的瀏覽器，不跨裝置、不寫進試算表。
- **標籤**：新增／編輯視窗的「標籤」欄可替一則新聞掛多個自訂標籤（每個最多 20 字、一則最多 10 個），用來標記稿件類型或主題，例如 `#動物`、`#懶人包`、`#颱風`。打完按 Enter、空白或逗號就加入；下方「用過的」會列出其他新聞用過的標籤（依輸入過濾），點一下加入，避免同義標籤打成兩種寫法（最多列 5 個，新聞庫與參考共用；參考的標籤要進過參考模式一次才會出現在這裡）；標籤上的 × 移除，輸入框空白時按退格刪掉最後一個。列表上方分類下面多一排「標籤」篩選（目前模式有任何標籤才出現）：**只列「全部」與目前範圍裡掛的文章最多的前 5 個標籤**，其餘用旁邊的「搜尋標籤」框找（打字即時過濾，按 Enter 選第一個、Esc 清除）；選中的標籤就算不在前 5 名也會一直顯示。可與分類（參考模式還有「人」）同時使用、在「已到期」也有效；卡片上的標籤點一下就只看那個標籤；搜尋也比對標籤。新聞庫與參考各記各的標籤篩選。標籤沒有管理頁，改名要逐筆編輯。
- **立即發布**：卡片上的綠色「立即發布」會在**新分頁**開啟「小編工具箱」（`https://toolbox-site.19jpz-3.workers.dev/`），等它回「準備好了」後，用瀏覽器的 `postMessage` 把這則新聞的網址與**目前顯示的那版改標**交給它（資料不放在連結上）。工具箱收到後自動開「排程發布」的新增發文、帶入文章與主圖，完成後把標題與貼文裡的【標題】換成該改標（不會自動發出，仍由你確認粉專與時間後送出）（輪播到第 2 版再按，就是第 2 版；沒有改標就只帶網址）。**防偽造**：工具箱只接受 origin 是 `https://unnn3ing-oss.github.io`（本站）的訊息，且要帶它發的一次性碼；本站也只回應「剛開的那個視窗」且 origin 是工具箱的訊息，並用寫死 origin 的 `postMessage`（不是 `*`）。所以必須工具箱先部署含這個功能的版本，本站才能併入。新分頁被瀏覽器擋住、或 15 秒內工具箱沒回應時，會提示並把網址複製起來。只收 `news.tvbs.com.tw` 的網址，其他網站的新聞不開新分頁、改為複製網址。不會改變這則新聞的「已使用」狀態。這條路徑不經過 Worker 或 Apps Script。
- **換登入密碼**：只改 Worker 的 Secret `APP_PASSWORD`（不用重新部署程式）。已登入的人到期前不受影響；要讓所有人立刻登出，更換 `API_TOKEN`（兩邊都要改）或另外設定 `SESSION_SECRET` 再更換它。
- **換 `API_TOKEN`**：Apps Script 的指令碼屬性與 Worker 的 Secret 兩邊都要改成同一個值。
- 程式（`Code.gs`）改版後，要「管理部署作業 → 編輯 → 新版本」才會生效，網址不變。`worker/index.js` 改版後，重新貼上並 Deploy。

## 開發

```bash
npm install
npm test            # 單元測試（lib、api、站台靜態檢查、workflow、機密掃描）
npm run test:e2e    # Playwright 冒煙測試（需要 Chromium）
npm run build       # 輸出 _site/
```

## 發布規則

功能分支開發 → PR → 併入 `main` 才算正式發布。Pages 只從 `main` 部署，且測試通過才會部署。

## 安全注意事項

- repo 與網頁是公開的，**不放任何機密**（密碼、Worker 與 Apps Script 的真實網址、試算表 ID）；測試內有機密掃描。
- 關卡有兩道：Worker 的登入密碼（至少 8 字元，放在 POST 內文，不放網址），以及 Apps Script 的 `API_TOKEN`（只有 Worker 知道）。網頁本身仍是不含資料的公開空殼。
- 登入憑證是有效 12 小時的簽章字串；「記住登入」會存在瀏覽器 localStorage，同一個 `github.io` 網域下的其他網頁讀得到，所以預設關閉。建議用沒有可疑外掛的瀏覽器個人檔案。懷疑外流時，更換簽章金鑰（`SESSION_SECRET`，沒設則為 `API_TOKEN`）即可讓所有憑證失效。
- Worker 只允許 `ALLOWED_ORIGIN` 這一個網站讀取回應；沒設定好 Secrets 時一律拒絕，不會放行。
- 網頁用嚴格 CSP（只允許自己的檔案與 `*.workers.dev`），所有文字以 `textContent` 輸出。
