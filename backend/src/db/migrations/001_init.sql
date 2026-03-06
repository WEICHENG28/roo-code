CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(254) NOT NULL,
  password_hash TEXT NOT NULL,
  display_name VARCHAR(100),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_active
  ON users(email)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_created_at
  ON users(created_at);

CREATE TABLE IF NOT EXISTS focus_sessions (
  session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  planned_duration_minutes INTEGER NOT NULL CHECK (planned_duration_minutes > 0 AND planned_duration_minutes <= 240),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ CHECK (ended_at >= started_at),
  status VARCHAR(16) NOT NULL CHECK (status IN ('active', 'stopped')),
  focus_rate NUMERIC(5,4) NOT NULL DEFAULT 0 CHECK (focus_rate >= 0 AND focus_rate <= 1),
  distracted_count INTEGER NOT NULL DEFAULT 0 CHECK (distracted_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT fk_focus_sessions_user
    FOREIGN KEY (user_id)
    REFERENCES users(user_id)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_started_at
  ON focus_sessions(user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_focus_sessions_status
  ON focus_sessions(status)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_focus_sessions_active_per_user
  ON focus_sessions(user_id)
  WHERE status = 'active' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS inference_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL,
  session_id UUID NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL,
  mime_type VARCHAR(32) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  image_sha256 CHAR(64) NOT NULL,
  label VARCHAR(16) NOT NULL CHECK (label IN ('Focus', 'Distracted', 'unknown')),
  confidence NUMERIC(5,4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  model_version VARCHAR(64) NOT NULL,
  latency_ms INTEGER NOT NULL CHECK (latency_ms >= 0),
  is_degraded BOOLEAN NOT NULL,
  reason VARCHAR(32) CHECK (reason IN ('ai_timeout', 'ai_unavailable')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT fk_inference_events_session
    FOREIGN KEY (session_id)
    REFERENCES focus_sessions(session_id)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_inference_events_session_created_at
  ON inference_events(session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inference_events_session_label
  ON inference_events(session_id, label);

CREATE INDEX IF NOT EXISTS idx_inference_events_created_at
  ON inference_events(created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inference_events_session_request
  ON inference_events(session_id, request_id);

