CREATE TABLE IF NOT EXISTS payment_orders (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('monthly','yearly','lifetime')),
  amount_toman BIGINT NOT NULL CHECK (amount_toman > 0),
  amount_rial BIGINT NOT NULL CHECK (amount_rial = amount_toman * 10),
  authority TEXT UNIQUE,
  ref_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS licenses (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL UNIQUE REFERENCES payment_orders(id),
  email TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_orders_authority_idx ON payment_orders(authority);
CREATE INDEX IF NOT EXISTS licenses_key_hash_idx ON licenses(key_hash);
