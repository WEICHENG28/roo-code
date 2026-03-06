# AI I/O Contract v1

本文件定義後端與 AI 推論服務之間的固定 I/O 合約，並凍結逾時與降級策略。

## 1. 全域規範

- 傳輸格式：`application/json`
- 呼叫方向：Backend -> AI Inference Service
- AI 逾時上限：1500ms
- 時間格式：ISO 8601 UTC
- ID 格式：UUID v4

## 2. Backend -> AI 輸入 Payload

Endpoint（內部服務）: `POST /infer`

### 2.1 Request Schema

| 欄位 | 型別 | 必填 | 規則 |
|---|---|---|---|
| `request_id` | `string` | 是 | UUID v4 |
| `session_id` | `string` | 是 | UUID v4 |
| `captured_at` | `string` | 是 | ISO 8601 UTC |
| `mime_type` | `string` | 是 | `image/jpeg` \| `image/png` \| `image/webp` |
| `image_base64` | `string` | 是 | 純 Base64，不含 data URL 前綴 |
| `timeout_ms` | `integer` | 是 | 固定傳入 `1500` |

### 2.2 Request Example

```json
{
  "request_id": "770e8400-e29b-41d4-a716-446655440000",
  "session_id": "660e8400-e29b-41d4-a716-446655440000",
  "captured_at": "2026-03-05T16:03:10Z",
  "mime_type": "image/jpeg",
  "image_base64": "iVBORw0KGgoAAAANSUhEUg...",
  "timeout_ms": 1500
}
```

## 3. AI -> Backend 回傳 Payload

### 3.1 Success Response Schema

| 欄位 | 型別 | 必填 | 規則 |
|---|---|---|---|
| `request_id` | `string` | 是 | UUID v4，需與輸入一致 |
| `label` | `string` | 是 | `Focus` \| `Distracted` \| `unknown` |
| `confidence` | `number` | 是 | 範圍 `0` 到 `1` |
| `model_version` | `string` | 是 | 模型版本字串 |
| `latency_ms` | `integer` | 是 | AI 處理延遲毫秒 |

### 3.2 Success Response Example

```json
{
  "request_id": "770e8400-e29b-41d4-a716-446655440000",
  "label": "Focus",
  "confidence": 0.93,
  "model_version": "focusnet-2026.03",
  "latency_ms": 118
}
```

## 4. Label 與數值語意

- `label` 枚舉：
  - `Focus`: 偵測為專注
  - `Distracted`: 偵測為分心
  - `unknown`: 無法可信判定（逾時或降級）
- `confidence`：
  - `Focus` / `Distracted` 時：建議 > 0，且 <= 1
  - `unknown` 時：固定 `0`
- `model_version`：不可為空字串
- `latency_ms`：非負整數

## 5. 逾時與降級策略

## 5.1 Timeout 規則

- 後端對 AI 呼叫 hard timeout 為 1500ms
- 超過 1500ms 視為 AI timeout，不等待後續結果

## 5.2 Fallback 規則

當 timeout 或 AI 不可用時，後端建立降級結果並回傳給前端／寫入 DB，規則固定如下：

- `label = "unknown"`
- `confidence = 0`
- `model_version = "focusnet-2026.03"`（沿用當前部署版號）
- `latency_ms = 1500`（timeout）或 `0`（AI 不可達立即失敗）
- `is_degraded = true`（此欄位由後端補入 API response 與 DB）
- `reason` 枚舉：
  - `ai_timeout`
  - `ai_unavailable`

## 5.3 不重試原則

- 單次影像請求在後端到 AI 層不做二次推論重試
- 目標為穩定取樣節奏與避免重複計數
- 若前端重送，需使用同一 `request_id`，後端以 `(session_id, request_id)` 去重

## 6. 與 API / DB 對齊規範

以下欄位需與外部 API 與資料庫一致：

- `label` 枚舉固定：`Focus`、`Distracted`、`unknown`
- `confidence` 範圍固定：`0` 到 `1`
- `model_version` 欄位名稱固定不變
- `latency_ms` 欄位名稱固定不變
- 降級語意固定：`unknown + is_degraded=true + reason`

本文件為 Gate A 驗證來源之一。
