# 部署步驟

全程大約 15 分鐘。需要：Node.js 20 以上、一個 Google 帳號。

## 1. 建立 Firebase 專案

1. 打開 [Firebase 主控台](https://console.firebase.google.com/) → **新增專案**，名稱可以用 `reeflight`（Google Analytics 可以關掉）。
2. 左側 **Build → Authentication** → 開始使用 → **登入方式** → 啟用 **Google**，選擇支援電子郵件後儲存。
3. 左側 **Build → Firestore Database** → 建立資料庫 → 位置選 `asia-east1 (台灣)` → 選 **正式版模式**（規則等一下會由我們部署）。
4. 專案總覽旁的齒輪 → **專案設定** → 「你的應用程式」→ 點 `</>` 新增 **Web 應用程式**（不用勾 Hosting）→ 複製畫面上的 `firebaseConfig`。

## 2. 填入設定

```bash
cp .env.example .env.local
```

把剛剛複製的值填進 `.env.local`：

```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=reeflight-xxxx.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=reeflight-xxxx
VITE_FIREBASE_STORAGE_BUCKET=reeflight-xxxx.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=1:...:web:...
VITE_USE_EMULATOR=false
```

`.env.local` 已經在 `.gitignore` 裡，不會被 commit。

## 3. 本機試跑

```bash
npm install
npm run dev
```

打開 http://localhost:5173 ，用 Google 登入，建立一個習慣、打卡看看。
（`localhost` 預設就在 Authentication 的「授權網域」裡。）

> 如果畫面上看到「沒有權限」，代表安全規則還沒部署，先做第 4 步。

## 4. 部署規則與網站

```bash
npx firebase login                # 用瀏覽器登入 Google 帳號
npx firebase use --add            # 選剛剛建立的專案，別名輸入 default
npm run deploy                    # 建置並部署 Hosting + Firestore 規則
```

完成後終端機會顯示網址，例如 `https://reeflight-xxxx.web.app`。
`*.web.app` 和 `*.firebaseapp.com` 會自動加進授權網域，直接就能登入。

之後改了程式，只要再跑一次 `npm run deploy`。只改規則可以用 `npx firebase deploy --only firestore:rules`。

## 5. 跑安全規則測試（選做，報告時可以展示）

需要 Java 21 以上（`java -version` 檢查）。

```bash
npm run test:rules
```

第一次會自動下載 Firestore Emulator。

## 常見問題

| 症狀 | 處理 |
|---|---|
| 登入跳出視窗後馬上關掉，錯誤 `auth/unauthorized-domain` | Authentication → 設定 → 授權網域，加入你的網域 |
| 寫入時出現「沒有權限」 | 確認已執行 `npm run deploy`（或 `--only firestore:rules`） |
| 畫面顯示「還沒有設定 Firebase」 | `.env.local` 沒有填，或改完沒重新啟動 `npm run dev` |
| 好友看不到我的礁 | 礁快照是自己打開 App 時寫入的，自己先開一次 App 就會出現 |
