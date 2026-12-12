CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('monthly','yearly','lifetime')),
  amount_toman INTEGER NOT NULL CHECK (amount_toman > 0),
  amount_rial INTEGER NOT NULL CHECK (amount_rial = amount_toman * 10),
  authority TEXT UNIQUE,
  ref_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  expires_at TEXT
);
CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES payment_orders(id),
  email TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS payment_orders_authority_idx ON payment_orders(authority);
CREATE INDEX IF NOT EXISTS licenses_key_hash_idx ON licenses(key_hash);
