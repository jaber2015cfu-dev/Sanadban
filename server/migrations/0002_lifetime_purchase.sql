ALTER TABLE payment_orders DROP CONSTRAINT IF EXISTS payment_orders_plan_check;
ALTER TABLE payment_orders ADD CONSTRAINT payment_orders_plan_check CHECK (plan IN ('lifetime'));
UPDATE payment_orders SET plan='lifetime', expires_at='9999-12-31 23:59:59+00' WHERE plan IN ('monthly','yearly');
UPDATE licenses SET expires_at='9999-12-31 23:59:59+00'
WHERE order_id IN (SELECT id FROM payment_orders WHERE plan='lifetime');
