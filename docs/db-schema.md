# DB Schema v1（PostgreSQL）

本文件定義 Phase 0 凍結版資料模型，採 PostgreSQL 型別與命名風格。

## 1. 全域資料規範

- DB: PostgreSQL 15+
- 主要鍵格式：`UUID`（建議 `gen_random_uuid()`）
- 時間欄位：`TIMESTAMPTZ`，儲存 UTC
- 軟刪除策略：`deleted_at TIMESTAMPTZ NULL`
- 時間戳策略：所有核心表皆有 `created_at`、`updated_at`
- API 對外時間格式：ISO 8601 UTC 字串

## 2. 文字 ERD

```text
users 1 --- n focus_sessions 1 --- n inference_events

users
  - user_id (PK)

focus_sessions
  - session_id (PK)
  - user_id (FK -> users.user_id)

inference_events
  - event_id (PK)
  - session_id (FK -> focus_sessions.session_id)
```

## 3. 資料表定義

## 3.1 users

用途：儲存會員帳號與驗證相關基本資料。

| 欄位 | PostgreSQL 型別 | Null | Key/Constraint | 說明 |
|---|---|---|---|---|
| `user_id` | `UUID` | NO | PK | 使用者 ID |
| `email` | `VARCHAR(254)` | NO | UNIQUE | 登入 email |
| `password_hash` | `TEXT` | NO |  | 密碼雜湊 |
| `display_name` | `VARCHAR(100)` | YES |  | 顯示名稱 |
| `last_login_at` | `TIMESTAMPTZ` | YES |  | 上次登入時間 |
| `created_at` | `TIMESTAMPTZ` | NO |  | 建立時間 |
| `updated_at` | `TIMESTAMPTZ` | NO |  | 更新時間 |
| `deleted_at` | `TIMESTAMPTZ` | YES |  | 軟刪除時間 |

索引策略：

- `UNIQUE INDEX uq_users_email_active ON users(email) WHERE deleted_at IS NULL`
- `INDEX idx_users_created_at ON users(created_at)`

## 3.2 focus_sessions

用途：儲存使用者每次專注任務生命週期與彙總指標。

| 欄位 | PostgreSQL 型別 | Null | Key/Constraint | 說明 |
|---|---|---|---|---|
| `session_id` | `UUID` | NO | PK | Session ID |
| `user_id` | `UUID` | NO | FK | 對應 `users.user_id` |
| `planned_duration_minutes` | `INTEGER` | NO | CHECK > 0 AND <= 240 | 規劃時長 |
| `started_at` | `TIMESTAMPTZ` | NO |  | 開始時間 |
| `ended_at` | `TIMESTAMPTZ` | YES | CHECK ended_at >= started_at | 結束時間 |
| `status` | `VARCHAR(16)` | NO | CHECK IN ('active','stopped') | 任務狀態 |
| `focus_rate` | `NUMERIC(5,4)` | NO | CHECK >= 0 AND <= 1 | 專注率 |
| `distracted_count` | `INTEGER` | NO | CHECK >= 0 | 分心次數 |
| `created_at` | `TIMESTAMPTZ` | NO |  | 建立時間 |
| `updated_at` | `TIMESTAMPTZ` | NO |  | 更新時間 |
| `deleted_at` | `TIMESTAMPTZ` | YES |  | 軟刪除時間 |

索引策略：

- `INDEX idx_focus_sessions_user_started_at ON focus_sessions(user_id, started_at DESC)`
- `INDEX idx_focus_sessions_status ON focus_sessions(status) WHERE deleted_at IS NULL`
- 活躍唯一性：
  - `UNIQUE INDEX uq_focus_sessions_active_per_user ON focus_sessions(user_id) WHERE status = 'active' AND deleted_at IS NULL`

## 3.3 inference_events

用途：儲存每次影像推論事件（含降級事件）。

| 欄位 | PostgreSQL 型別 | Null | Key/Constraint | 說明 |
|---|---|---|---|---|
| `event_id` | `UUID` | NO | PK | 事件 ID |
| `request_id` | `UUID` | NO | UNIQUE(session_id, request_id) | 去重請求 ID |
| `session_id` | `UUID` | NO | FK | 對應 `focus_sessions.session_id` |
| `captured_at` | `TIMESTAMPTZ` | NO |  | 前端擷取時間 |
| `mime_type` | `VARCHAR(32)` | NO | CHECK IN ('image/jpeg','image/png','image/webp') | 影像 MIME |
| `image_sha256` | `CHAR(64)` | NO |  | 影像摘要（不落地原圖） |
| `label` | `VARCHAR(16)` | NO | CHECK IN ('Focus','Distracted','unknown') | AI 標籤 |
| `confidence` | `NUMERIC(5,4)` | NO | CHECK >= 0 AND <= 1 | 信心分數 |
| `model_version` | `VARCHAR(64)` | NO |  | 模型版本 |
| `latency_ms` | `INTEGER` | NO | CHECK >= 0 | 推論延遲 |
| `is_degraded` | `BOOLEAN` | NO |  | 是否降級 |
| `reason` | `VARCHAR(32)` | YES | CHECK IN ('ai_timeout','ai_unavailable') | 降級原因 |
| `created_at` | `TIMESTAMPTZ` | NO |  | 寫入時間 |
| `updated_at` | `TIMESTAMPTZ` | NO |  | 更新時間 |
| `deleted_at` | `TIMESTAMPTZ` | YES |  | 軟刪除時間 |

索引策略：

- `INDEX idx_inference_events_session_created_at ON inference_events(session_id, created_at DESC)`
- `INDEX idx_inference_events_session_label ON inference_events(session_id, label)`
- `INDEX idx_inference_events_created_at ON inference_events(created_at DESC)`
- 去重：`UNIQUE INDEX uq_inference_events_session_request ON inference_events(session_id, request_id)`

## 4. PK / FK 與關聯完整性

- `focus_sessions.user_id` FK -> `users.user_id`（`ON UPDATE RESTRICT ON DELETE RESTRICT`）
- `inference_events.session_id` FK -> `focus_sessions.session_id`（`ON UPDATE RESTRICT ON DELETE RESTRICT`）
- 軟刪除資料不可做硬刪除連鎖，透過應用層過濾 `deleted_at IS NULL`

## 5. 報告指標欄位來源定義

以下指標需與 API 回傳一致：

## 5.1 專注率 `focus_rate`

- 來源：`inference_events.label`
- 計算母體：指定 `session_id` 且 `deleted_at IS NULL` 的全部事件
- 公式：
  - `focus_rate = focus_events / total_events`
  - `focus_events = count(label = 'Focus')`
  - `total_events = count(all)`
- 邊界：`total_events = 0` 時，`focus_rate = 0`
- `unknown` 事件納入 `total_events` 分母

## 5.2 分心次數 `distracted_count`

- 來源：`inference_events.label`
- 公式：`distracted_count = count(label = 'Distracted')`
- `unknown` 不計入分心次數

## 6. AI 逾時降級入庫規範

- AI 回應超過 1500ms 時，仍須寫入 `inference_events`
- 寫入欄位固定：
  - `label = 'unknown'`
  - `confidence = 0`
  - `latency_ms = 1500`
  - `is_degraded = true`
  - `reason = 'ai_timeout'`

此規則必須與 API 合約及 AI I/O 合約一致。
