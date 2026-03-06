# Phase 4 Dashboard（UI + Styling）

此目錄提供登入後儀表板畫面，展示：

- 專注時間（`focus_duration_seconds`）
- 專注率（`focus_rate`）
- 分心次數（`distracted_count`）

資料來源：

1. Firebase Auth（登入與 token）
2. Firestore（`focus_session_stats`）
3. Backend API（`/api/v1/auth/login`、`/api/v1/health`）

## 使用方式

1. 開啟 [`index.html`](./index.html)
2. 在頁首 `window.FOCUS_APP_CONFIG` 填入：
   - `apiBaseUrl`
   - `firebaseApiKey`
   - `firebaseAuthDomain`
   - `firebaseProjectId`
   - `firebaseAppId`
   - `firebaseStatsCollection`
3. 以 Firebase Email/Password 登入

## 檔案結構

- [`index.html`](./index.html)：主頁面
- [`styles.css`](./styles.css)：RWD 樣式
- [`src/main.js`](./src/main.js)：登入流程與資料刷新
- [`src/firebase-client.js`](./src/firebase-client.js)：Firebase SDK 封裝
- [`src/api-client.js`](./src/api-client.js)：後端 API 客戶端
- [`src/dashboard.js`](./src/dashboard.js)：統計聚合與渲染
- [`src/components/stat-card.js`](./src/components/stat-card.js)：KPI 卡片元件

