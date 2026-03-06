# Gate A 規格一致性檢核表

本文件用於 Phase 0 Gate A 驗收，確認 [`docs/api-contract.md`](docs/api-contract.md)、[`docs/db-schema.md`](docs/db-schema.md)、[`docs/ai-io-contract.md`](docs/ai-io-contract.md) 三者對齊。

## 1. 對齊矩陣（API vs DB vs AI）

| 主題 | API 契約 | DB Schema | AI I/O 契約 | 對齊要求 |
|---|---|---|---|---|
| 身分驗證 | JWT Bearer + refresh token | users 儲存帳號資料 | 不介入 | Auth 流程以 API 為準，DB 可支援帳號識別 |
| ID 格式 | `user_id` `session_id` `event_id` `request_id` 皆 UUID v4 | 對應欄位皆 `UUID` | `request_id` `session_id` 為 UUID v4 | 全鏈路 UUID v4 |
| 時間格式 | ISO 8601 UTC | `TIMESTAMPTZ` UTC | ISO 8601 UTC | 對外字串與入庫時間語意一致 |
| Label 枚舉 | `Focus` `Distracted` `unknown` | `label` CHECK 同枚舉 | `label` 同枚舉 | 完全一致，不可增刪 |
| Confidence | `0~1` | `NUMERIC(5,4)` CHECK `0~1` | `0~1` | 範圍一致 |
| Model 版本 | `model_version` | `model_version` | `model_version` | 欄位名與語意一致 |
| 延遲毫秒 | `latency_ms` | `latency_ms` | `latency_ms` | 欄位名與單位一致 |
| 逾時門檻 | 1500ms | timeout 降級入庫規則 | hard timeout 1500ms | 數值固定一致 |
| 逾時降級 | `unknown` + `is_degraded=true` + `reason=ai_timeout` | 同規則寫入 | fallback 同規則 | 三方同語意 |
| 去重語意 | `request_id` 重送去重 | UNIQUE(session_id, request_id) | 前端重送沿用 request_id | 去重鍵一致 |
| 報告指標 | 回傳 `focus_rate` `distracted_count` | 定義來源與公式 | 不直接輸出報告 | 指標來源可追溯 |
| 影像格式 | Base64 + MIME，大小限制 2 MiB | 儲存 `mime_type` 與 `image_sha256` | 輸入需 Base64 + MIME | 影像欄位語意一致 |

## 2. 可驗證檢核項（至少 10 條）

> 判準規則：每條皆可標記 `PASS` 或 `FAIL`，並提供具體證據（文件章節與欄位）。

| 編號 | 檢核項 | PASS 判準 | FAIL 判準 |
|---|---|---|---|
| A-01 | Auth 機制為 JWT Bearer + refresh token | API 明確定義 login refresh logout，且 refresh token 可輪替 | 任一端點或流程缺漏，或非 Bearer JWT |
| A-02 | 全文件 ID 格式統一 UUID v4 | API DB AI 三文件均標示 UUID v4 | 任一文件使用不同 ID 形式 |
| A-03 | 全文件時間格式統一 UTC | API 與 AI 宣告 ISO 8601 UTC，DB 使用 TIMESTAMPTZ UTC | 任一文件未指定 UTC 或格式不一致 |
| A-04 | Label 枚舉完全一致 | 三文件皆僅有 Focus Distracted unknown | 任一文件多出或缺少枚舉值 |
| A-05 | Confidence 範圍一致 | 三文件皆規範 0 到 1 | 任一文件範圍不同 |
| A-06 | AI timeout 為 1500ms | API DB AI 皆寫明 1500ms | 任一文件為不同逾時值 |
| A-07 | Timeout 降級為 unknown 且可落庫 | API 回傳 unknown + is_degraded，DB 固定寫入規則，AI fallback 對齊 | 任一文件缺少 unknown 降級定義 |
| A-08 | 去重鍵一致 | API 要求 request_id，DB 有 UNIQUE(session_id, request_id)，AI 也要求 request_id | 任一端未定義去重或鍵不一致 |
| A-09 | 影像欄位格式一致 | API 與 AI 均要求 Base64 + MIME，MIME 枚舉一致 | MIME 或 Base64 規範不一致 |
| A-10 | 影像大小限制可驗證 | API 明定 2 MiB 與錯誤碼 413 | 無大小限制或錯誤碼未定義 |
| A-11 | 報告指標來源可追溯 | DB 定義 focus_rate distracted_count 來源與公式，API 使用同欄位回傳 | 指標無來源或名稱不一致 |
| A-12 | 錯誤碼語意一致可執行 | API 錯誤碼總表含端點使用到的 code，語意無衝突 | 端點使用未定義 code 或同碼異義 |

## 3. Gate A 驗收執行方式

1. 逐條檢核 A-01 到 A-12。
2. 每條記錄證據位置（文件與段落）。
3. 若出現 FAIL，需在同一 Phase 0 修正文件後重驗。
4. 全數 PASS 方可進入後續 Code 實作階段。
