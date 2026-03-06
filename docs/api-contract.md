# API Contract v1

本文件定義 Web 後端 API 合約，供前端與後端實作對齊。此版本為 Phase 0 規格凍結版，不含實作細節。

## 1. 全域規範

- Base URL: `/api/v1`
- Content-Type: `application/json; charset=utf-8`
- Auth: `Authorization: Bearer <access_token>`（JWT）
- Token 流程：短效 access token + 長效 refresh token
- 時間格式：ISO 8601 UTC（例：`2026-03-05T15:30:00Z`）
- ID 格式：UUID v4 字串（例：`550e8400-e29b-41d4-a716-446655440000`）
- AI 推論逾時：1500ms；逾時時回傳 `unknown`（degraded）

## 2. 欄位型別定義

| 型別 | 說明 |
|---|---|
| `uuid` | UUID v4 字串 |
| `string` | UTF-8 字串 |
| `email` | RFC 5322 相容 email |
| `int` | 32-bit signed integer |
| `float` | 浮點數 |
| `bool` | 布林值 |
| `datetime` | ISO 8601 UTC 時間字串 |

## 3. 影像欄位規範

- 欄位：`image_base64`, `mime_type`
- `image_base64`：不含 Data URL 前綴的純 Base64 字串
- `mime_type`：僅允許 `image/jpeg`、`image/png`、`image/webp`
- 單張大小上限：2 MiB（Base64 解碼後）
- 建議解析度：最短邊 ≥ 224px
- 後端驗證失敗回應：`400 VALIDATION_ERROR`

## 4. 錯誤碼語意

### 4.1 HTTP 狀態碼

- `400` 參數或格式錯誤
- `401` 未登入或 token 無效
- `403` 權限不足
- `404` 資源不存在
- `409` 狀態衝突（例如重複啟動 session）
- `413` 影像過大
- `422` 業務規則不成立
- `429` 請求過量
- `500` 伺服器內部錯誤
- `503` 相依服務不可用

### 4.2 錯誤物件格式

```json
{
  "error": {
    "code": "AUTH_INVALID_TOKEN",
    "message": "Access token is invalid or expired",
    "details": null,
    "request_id": "2e6f35dd-f0a3-4a7f-8d4b-2b3014f6a3af"
  }
}
```

常用 `error.code`：

- `AUTH_INVALID_CREDENTIALS`
- `AUTH_INVALID_TOKEN`
- `AUTH_REFRESH_TOKEN_INVALID`
- `VALIDATION_ERROR`
- `PAYLOAD_TOO_LARGE`
- `SESSION_ALREADY_ACTIVE`
- `SESSION_NOT_ACTIVE`
- `RESOURCE_NOT_FOUND`
- `BUSINESS_RULE_VIOLATION`
- `INFERENCE_TIMEOUT_DEGRADED`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

## 5. 重試語意

- 前端可重試條件：`429`、`500`、`503`、網路失敗
- 前端不可重試條件：`400`、`401`、`403`、`404`、`409`、`413`、`422`
- 建議重試策略：最多 2 次，指數退避 `200ms -> 500ms`
- `POST /inference/events` 為可重送端點：需提供 `request_id`（UUID）做去重
- AI 內部呼叫不做第二次推論重試；逾時直接降級 `unknown`

---

## 6. API 清單

## 6.1 Auth

### 6.1.1 Login

- Method: `POST`
- Path: `/api/v1/auth/login`
- Auth: 無

#### Request JSON Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `email` | `email` | 是 | 使用者 email |
| `password` | `string` | 是 | 明文密碼（TLS 傳輸） |

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `user_id` | `uuid` | 是 | 使用者 ID |
| `access_token` | `string` | 是 | JWT access token |
| `access_token_expires_at` | `datetime` | 是 | access token 到期時間 |
| `refresh_token` | `string` | 是 | refresh token |
| `refresh_token_expires_at` | `datetime` | 是 | refresh token 到期時間 |

#### 錯誤碼

- `400 VALIDATION_ERROR`
- `401 AUTH_INVALID_CREDENTIALS`
- `429 RATE_LIMITED`

#### 範例

Request:

```json
{
  "email": "alice@example.com",
  "password": "Passw0rd!"
}
```

Response 200:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "access_token": "eyJhbGciOi...",
  "access_token_expires_at": "2026-03-05T16:30:00Z",
  "refresh_token": "rft_7f0f...",
  "refresh_token_expires_at": "2026-03-12T15:30:00Z"
}
```

### 6.1.2 Refresh Token

- Method: `POST`
- Path: `/api/v1/auth/refresh`
- Auth: 無

#### Request JSON Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `refresh_token` | `string` | 是 | 有效 refresh token |

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `access_token` | `string` | 是 | 新 JWT access token |
| `access_token_expires_at` | `datetime` | 是 | 新到期時間 |
| `refresh_token` | `string` | 是 | 旋轉後 refresh token |
| `refresh_token_expires_at` | `datetime` | 是 | 新 refresh token 到期時間 |

#### 錯誤碼

- `400 VALIDATION_ERROR`
- `401 AUTH_REFRESH_TOKEN_INVALID`

#### 範例

```json
{
  "refresh_token": "rft_7f0f..."
}
```

```json
{
  "access_token": "eyJhbGciOi...",
  "access_token_expires_at": "2026-03-05T17:00:00Z",
  "refresh_token": "rft_9c4a...",
  "refresh_token_expires_at": "2026-03-12T16:00:00Z"
}
```

### 6.1.3 Logout

- Method: `POST`
- Path: `/api/v1/auth/logout`
- Auth: Bearer required

#### Request JSON Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `refresh_token` | `string` | 是 | 需一併撤銷的 refresh token |

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `success` | `bool` | 是 | 是否成功登出 |

#### 錯誤碼

- `401 AUTH_INVALID_TOKEN`

#### 範例

```json
{
  "refresh_token": "rft_9c4a..."
}
```

```json
{
  "success": true
}
```

## 6.2 Session 啟停

### 6.2.1 Start Session

- Method: `POST`
- Path: `/api/v1/focus-sessions/start`
- Auth: Bearer required

#### Request JSON Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `planned_duration_minutes` | `int` | 是 | 預計專注分鐘數，範圍 1~240 |

#### Response 201 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `session_id` | `uuid` | 是 | Session ID |
| `user_id` | `uuid` | 是 | 使用者 ID |
| `started_at` | `datetime` | 是 | 啟動時間 |
| `status` | `string` | 是 | 固定為 `active` |

#### 錯誤碼

- `400 VALIDATION_ERROR`
- `401 AUTH_INVALID_TOKEN`
- `409 SESSION_ALREADY_ACTIVE`

#### 範例

```json
{
  "planned_duration_minutes": 25
}
```

```json
{
  "session_id": "660e8400-e29b-41d4-a716-446655440000",
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "started_at": "2026-03-05T16:00:00Z",
  "status": "active"
}
```

### 6.2.2 Stop Session

- Method: `POST`
- Path: `/api/v1/focus-sessions/{session_id}/stop`
- Auth: Bearer required

#### Path Params

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `session_id` | `uuid` | 是 | 要停止的 Session |

#### Request JSON Schema

空物件 `{}`。

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `session_id` | `uuid` | 是 | Session ID |
| `ended_at` | `datetime` | 是 | 結束時間 |
| `status` | `string` | 是 | 固定為 `stopped` |
| `focus_rate` | `float` | 是 | 範圍 0~1，公式見 DB 文件 |
| `distracted_count` | `int` | 是 | 分心次數 |

#### 錯誤碼

- `401 AUTH_INVALID_TOKEN`
- `404 RESOURCE_NOT_FOUND`
- `409 SESSION_NOT_ACTIVE`

#### 範例

```json
{
  "session_id": "660e8400-e29b-41d4-a716-446655440000",
  "ended_at": "2026-03-05T16:25:00Z",
  "status": "stopped",
  "focus_rate": 0.84,
  "distracted_count": 3
}
```

## 6.3 影像上傳推論

### 6.3.1 Create Inference Event

- Method: `POST`
- Path: `/api/v1/inference/events`
- Auth: Bearer required

#### Request JSON Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `request_id` | `uuid` | 是 | 請求去重 ID（同值重送視為同一請求） |
| `session_id` | `uuid` | 是 | 所屬專注 session |
| `captured_at` | `datetime` | 是 | 影像擷取時間 |
| `mime_type` | `string` | 是 | `image/jpeg` \| `image/png` \| `image/webp` |
| `image_base64` | `string` | 是 | 純 Base64 內容 |

#### Response 201 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `event_id` | `uuid` | 是 | 推論事件 ID |
| `session_id` | `uuid` | 是 | Session ID |
| `label` | `string` | 是 | `Focus` \| `Distracted` \| `unknown` |
| `confidence` | `float` | 是 | 範圍 0~1 |
| `model_version` | `string` | 是 | 模型版本 |
| `latency_ms` | `int` | 是 | AI 回應延遲 |
| `is_degraded` | `bool` | 是 | 是否為降級結果 |
| `reason` | `string` | 否 | `ai_timeout`、`ai_unavailable` 等 |
| `created_at` | `datetime` | 是 | 寫入時間 |

#### 逾時與降級語意

- 後端呼叫 AI 最大等待 1500ms
- 超過 1500ms：
  - `label = "unknown"`
  - `confidence = 0`
  - `is_degraded = true`
  - `reason = "ai_timeout"`
  - 回 HTTP `201`（事件建立成功）
  - 同時在 response header 附加 `X-Inference-Degraded: true`

#### 錯誤碼

- `400 VALIDATION_ERROR`
- `401 AUTH_INVALID_TOKEN`
- `404 RESOURCE_NOT_FOUND`
- `413 PAYLOAD_TOO_LARGE`
- `422 BUSINESS_RULE_VIOLATION`
- `429 RATE_LIMITED`

#### 範例

Request:

```json
{
  "request_id": "770e8400-e29b-41d4-a716-446655440000",
  "session_id": "660e8400-e29b-41d4-a716-446655440000",
  "captured_at": "2026-03-05T16:03:10Z",
  "mime_type": "image/jpeg",
  "image_base64": "iVBORw0KGgoAAAANSUhEUg..."
}
```

Response 201（正常）:

```json
{
  "event_id": "880e8400-e29b-41d4-a716-446655440000",
  "session_id": "660e8400-e29b-41d4-a716-446655440000",
  "label": "Focus",
  "confidence": 0.93,
  "model_version": "focusnet-2026.03",
  "latency_ms": 118,
  "is_degraded": false,
  "created_at": "2026-03-05T16:03:10Z"
}
```

Response 201（逾時降級）:

```json
{
  "event_id": "880e8400-e29b-41d4-a716-446655440001",
  "session_id": "660e8400-e29b-41d4-a716-446655440000",
  "label": "unknown",
  "confidence": 0,
  "model_version": "focusnet-2026.03",
  "latency_ms": 1500,
  "is_degraded": true,
  "reason": "ai_timeout",
  "created_at": "2026-03-05T16:03:12Z"
}
```

## 6.4 歷史查詢

### 6.4.1 List Focus Sessions

- Method: `GET`
- Path: `/api/v1/focus-sessions`
- Auth: Bearer required

#### Query Params

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `from` | `datetime` | 否 | 起始時間（含） |
| `to` | `datetime` | 否 | 結束時間（含） |
| `limit` | `int` | 否 | 預設 20，最大 100 |
| `offset` | `int` | 否 | 預設 0 |

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `items` | `array` | 是 | session 清單 |
| `items[].session_id` | `uuid` | 是 | Session ID |
| `items[].started_at` | `datetime` | 是 | 開始時間 |
| `items[].ended_at` | `datetime` | 否 | 結束時間 |
| `items[].planned_duration_minutes` | `int` | 是 | 計畫分鐘數 |
| `items[].focus_rate` | `float` | 是 | 0~1 |
| `items[].distracted_count` | `int` | 是 | 分心次數 |
| `total` | `int` | 是 | 總筆數 |

#### 錯誤碼

- `400 VALIDATION_ERROR`
- `401 AUTH_INVALID_TOKEN`

#### 範例

```json
{
  "items": [
    {
      "session_id": "660e8400-e29b-41d4-a716-446655440000",
      "started_at": "2026-03-05T16:00:00Z",
      "ended_at": "2026-03-05T16:25:00Z",
      "planned_duration_minutes": 25,
      "focus_rate": 0.84,
      "distracted_count": 3
    }
  ],
  "total": 1
}
```

### 6.4.2 Get Session Detail

- Method: `GET`
- Path: `/api/v1/focus-sessions/{session_id}`
- Auth: Bearer required

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `session_id` | `uuid` | 是 | Session ID |
| `user_id` | `uuid` | 是 | 使用者 ID |
| `started_at` | `datetime` | 是 | 開始時間 |
| `ended_at` | `datetime` | 否 | 結束時間 |
| `planned_duration_minutes` | `int` | 是 | 計畫分鐘數 |
| `focus_rate` | `float` | 是 | 0~1 |
| `distracted_count` | `int` | 是 | 分心次數 |
| `inference_summary` | `object` | 是 | 推論摘要 |
| `inference_summary.total_events` | `int` | 是 | 總事件數 |
| `inference_summary.focus_events` | `int` | 是 | Focus 事件數 |
| `inference_summary.distracted_events` | `int` | 是 | Distracted 事件數 |
| `inference_summary.unknown_events` | `int` | 是 | unknown 事件數 |

#### 錯誤碼

- `401 AUTH_INVALID_TOKEN`
- `404 RESOURCE_NOT_FOUND`

## 6.5 健康檢查

### 6.5.1 Health

- Method: `GET`
- Path: `/api/v1/health`
- Auth: 無

#### Response 200 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `status` | `string` | 是 | `ok` |
| `time` | `datetime` | 是 | 伺服器時間 |
| `dependencies` | `object` | 是 | 相依健康狀態 |
| `dependencies.db` | `string` | 是 | `ok` \| `degraded` |
| `dependencies.ai` | `string` | 是 | `ok` \| `degraded` |

#### Response 503 Schema

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `status` | `string` | 是 | `degraded` |
| `time` | `datetime` | 是 | 伺服器時間 |
| `dependencies` | `object` | 是 | 相依健康狀態 |

#### 範例

```json
{
  "status": "ok",
  "time": "2026-03-05T16:05:00Z",
  "dependencies": {
    "db": "ok",
    "ai": "degraded"
  }
}
```
