ALTER TABLE inference_events
  ADD COLUMN IF NOT EXISTS ai_timeout BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS fallback_reason VARCHAR(64),
  ADD COLUMN IF NOT EXISTS ai_latency_ms INTEGER;

ALTER TABLE inference_events
  DROP CONSTRAINT IF EXISTS inference_events_ai_latency_ms_check;

ALTER TABLE inference_events
  ADD CONSTRAINT inference_events_ai_latency_ms_check CHECK (ai_latency_ms IS NULL OR ai_latency_ms >= 0);

