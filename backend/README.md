# Backend Phase 1 Skeleton

本目錄提供 Phase 1 基礎建設：Express 專案初始化、路由骨架、migration 與 health endpoint。

## 1. 環境需求

- Node.js 18+
- npm 9+
- PostgreSQL 15+

## 2. 安裝

```bash
cd backend
npm install
```

## 3. 環境變數

1. 複製 `.env.example` 為 `.env`
2. 依實際環境填寫：

- `PORT`：預設 `3000`
- `API_BASE_PATH`：預設 `/api/v1`
- `DATABASE_URL`：PostgreSQL 連線字串
- `AI_TIMEOUT_MS`：依契約固定 `1500`
- `MAX_IMAGE_SIZE_BYTES`：依契約固定 `2097152`（2 MiB）

## 4. Migration

執行初始 migration：

```bash
npm run migrate
```

目前 migration 會：

- 建立 `users`
- 建立 `focus_sessions`
- 建立 `inference_events`
- 建立 `schema_migrations` 追蹤表
- 建立 PK/FK、唯一索引、必要索引

## 5. 啟動

開發模式：

```bash
npm run dev
```

正式模式：

```bash
npm start
```

## 6. 目前骨架範圍

- `GET /api/v1/health`：已實作，回傳 `200`
- 其餘 Phase 2 路由目前僅回傳 `501 NOT_IMPLEMENTED`，統一 JSON 並附上 TODO 註記：
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/refresh`
  - `POST /api/v1/auth/logout`
  - `POST /api/v1/focus-sessions/start`
  - `POST /api/v1/focus-sessions/:session_id/stop`
  - `GET /api/v1/focus-sessions/:session_id`
  - `POST /api/v1/inference/events`
  - `GET /api/v1/history/sessions`
  - `GET /api/v1/history/sessions/:session_id`

## 7. Phase 1 限制

- 本階段不含 Auth、Session、Inference、History 業務邏輯。
- 僅提供可啟動的 API 基礎骨架、middleware、migration runner。

