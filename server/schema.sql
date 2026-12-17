CREATE TABLE IF NOT EXISTS jjtrip_backups (
  key_hash text PRIMARY KEY CHECK (length(key_hash) = 64),
  payload text NOT NULL CHECK (octet_length(payload) BETWEEN 40 AND 524288),
  version uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
