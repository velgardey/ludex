-- Clients also use playedOn for device names. Preserve old date columns for
-- existing rows and older readers during rollout. No table rewrite needed.
ALTER TABLE library_entries ADD COLUMN IF NOT EXISTS played_on_label text;
ALTER TABLE library_runs ADD COLUMN IF NOT EXISTS played_on_label text;
