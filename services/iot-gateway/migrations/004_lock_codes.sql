-- 門鎖密碼同步（Lock Code API）。完整 30 天清單與增量批次皆以 AES-GCM 加密保存，不落明碼
CREATE TABLE IF NOT EXISTS lock_code_sets (
  site_id      text PRIMARY KEY REFERENCES sites(site_id) ON DELETE CASCADE,
  seq          integer NOT NULL,
  hash         text NOT NULL,
  ciphertext   text NOT NULL,
  code_count   integer NOT NULL,
  window_from  timestamptz NOT NULL,
  window_to    timestamptz NOT NULL,
  updated_at   timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS lock_code_batches (
  site_id     text NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
  seq         integer NOT NULL,
  op          text NOT NULL CHECK (op IN ('ADD', 'DELETE')),
  code_count  integer NOT NULL,
  ciphertext  text NOT NULL,
  created_at  timestamptz NOT NULL,
  PRIMARY KEY (site_id, seq)
);
