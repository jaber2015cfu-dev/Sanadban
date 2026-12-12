PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE payment_orders_new (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('lifetime')),
  amount_toman INTEGER NOT NULL CHECK (amount_toman > 0),
  amount_rial INTEGER NOT NULL CHECK (amount_rial = amount_toman * 10),
  authority TEXT UNIQUE,
  ref_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  expires_at TEXT
);
INSERT INTO payment_orders_new SELECT id,email,'lifetime',amount_toman,amount_rial,authority,ref_id,status,created_at,paid_at,expires_at FROM payment_orders WHERE plan IN ('monthly','yearly');
CREATE TABLE licenses_new (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES payment_orders_new(id),
  email TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO licenses_new SELECT l.id,l.order_id,l.email,l.key_hash,l.status,
  CASE WHEN o.plan IN ('monthly','yearly') THEN '9999-12-31T23:59:59.000Z' ELSE l.expires_at END,
  l.created_at
FROM licenses l JOIN payment_orders o ON o.id=l.order_id
WHERE o.plan IN ('monthly','yearly');
DROP TABLE licenses;
DROP TABLE payment_orders;
ALTER TABLE payment_orders_new RENAME TO payment_orders;
ALTER TABLE licenses_new RENAME TO licenses;
CREATE INDEX IF NOT EXISTS payment_orders_authority_idx ON payment_orders(authority);
CREATE INDEX IF NOT EXISTS licenses_key_hash_idx ON licenses(key_hash);
COMMIT;
PRAGMA foreign_keys=ON;
