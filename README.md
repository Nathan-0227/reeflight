# 🪸 Reeflight 礁光

> 一個會發光的深海珊瑚礁：每天的習慣、任務和專注時間，會讓你的礁慢慢長大、越來越亮。

SPA + React + Firebase Auth + Cloud Firestore + Firebase Hosting 的課程專案。
需求與設計決策見 [docs/SPEC.md](docs/SPEC.md)，討論過程見 [docs/GRILLING-LOG.md](docs/GRILLING-LOG.md)。

## 功能

**第一階段：個人功能**
- Google 登入、跨裝置同步、離線也能打卡（Firestore 離線快取）
- 習慣：完成型／次數型、每天／指定星期幾、封存（石化珊瑚）、恢復、永久刪除
- 打卡與補打卡（今天＋前 7 天）、每個習慣與整片礁的連勝
- 任務：截止日、分類標籤、備註、過期標紅；重要日期倒數
- 番茄鐘：25+5、50+10、自訂；可綁定習慣或任務；切分頁、重新整理都不會算錯；提示音、分頁標題倒數
- 珊瑚礁（SVG + CSS）：習慣 → 珊瑚群、任務 → 魚、專注 → 浮游光點；連勝越長越亮、錯過會白化、永遠不會死；縮放捲動、點珊瑚看詳細
- 統計：本週／本月完成率、每天與每週專注分鐘、時間花在哪裡、月曆

**第二階段：社交功能**
- 個人資料（顯示名稱、海洋生物頭像）、6 碼好友代碼（可重新產生）
- 好友邀請（接受、拒絕、取消）、刪除好友、封鎖、上限 50 人
- 每個習慣三種隱私：🔒 私人、👥 好友可見、🌐 公開（預設私人）
- 參觀好友的礁（私人習慣只會是「神秘珊瑚」）
- 鼓勵小魚（最多 50 字、每天對同一人 1 隻、在礁上游 7 天、可刪除或檢舉）
- 小鈴鐺紅點、公開分享連結（訪客免登入）

## 專案結構

```
src/
  engine/        礁引擎：純邏輯的深模組（不依賴 Firebase、React、系統時間）
  data/          資料存取層：Firestore 讀寫、即時訂閱、番茄鐘控制器
  components/    礁畫面（Reef.tsx、coral.ts）與共用元件
  pages/         各頁面
firestore.rules  安全規則（所有規則都在這裡強制執行）
tests/rules/     安全規則測試（Firebase Emulator）
```

## 開發

```bash
npm install
cp .env.example .env.local   # 填入 Firebase Web 設定
npm run dev                  # http://localhost:5173
npm test                     # 礁引擎單元測試＋畫面冒煙測試
npm run test:rules           # 安全規則測試（需要 Java 21 以上）
```

部署步驟見 [docs/DEPLOY.md](docs/DEPLOY.md)。

## 測試

| 接縫 | 工具 | 內容 |
|---|---|---|
| 礁引擎 | Vitest | 排定日、完成判斷、連勝（跨月／跨年／閏年）、補登、白化、亮度、整片礁、魚、光點、番茄鐘狀態機、快照隱私 |
| 安全規則 | Firebase Emulator + `@firebase/rules-unit-testing` | 私人資料隔離、補登範圍、快照與公開礁、好友代碼、邀請、50 人上限、鼓勵小魚 |
| 畫面 | React Testing Library | 礁能正常顯示、點珊瑚看詳細、珊瑚形狀只會往後長 |
