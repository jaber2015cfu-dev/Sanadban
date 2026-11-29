import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const { Pool } = pg;
const app = express();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 3000);
const baseUrl = (process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
const sandbox = process.env.ZARINPAL_SANDBOX === 'true';
const gatewayBase = sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
const startPayBase = sandbox ? 'https://sandbox.zarinpal.com/pg/StartPay/' : 'https://www.zarinpal.com/pg/StartPay/';
const merchantId = process.env.ZARINPAL_MERCHANT_ID || '';
const licenseSecret = process.env.LICENSE_SECRET || '';
const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
}) : null;

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: '20kb' }));
app.use('/api/payments', rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false }));

function configError() {
  if (!pool) return 'DATABASE_URL تنظیم نشده است.';
  if (!merchantId) return 'شناسه پذیرنده زرین‌پال در تنظیمات سرور ثبت نشده است.';
  if (licenseSecret.length < 32) return 'کلید امن صدور مجوز باید حداقل ۳۲ نویسه باشد.';
  if (!baseUrl || !baseUrl.startsWith('https://')) return 'آدرس عمومی HTTPS برنامه تنظیم نشده است.';
  return null;
}
function price(plan) {
  const raw = plan === 'monthly' ? process.env.MONTHLY_PRICE_TOMAN : process.env.YEARLY_PRICE_TOMAN;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
function hashLicense(key) {
  return crypto.createHash('sha256').update(key).digest('hex');
}
function makeLicense(orderId) {
  const digest = crypto.createHmac('sha256', licenseSecret).update(orderId).digest('hex').slice(0, 32).toUpperCase();
  return 'SANAD-' + digest.match(/.{1,4}/g).join('-');
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
async function initialize() {
  if (!pool) return;
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
}
app.get('/api/health', async (_req, res) => {
  try {
    if (!pool) return res.status(503).json({ ok: false, database: false });
    await pool.query('SELECT 1');
    res.json({ ok: true, database: true });
  } catch { res.status(503).json({ ok: false, database: false }); }
});
app.get('/api/plans', (_req, res) => {
  res.json({ currency: 'IRR', displayCurrency: 'TOMAN', plans: {
    monthly: { enabled: Boolean(price('monthly')), priceToman: price('monthly'), durationDays: 30 },
    yearly: { enabled: Boolean(price('yearly')), priceToman: price('yearly'), durationDays: 365 }
  }});
});
app.post('/api/payments/zarinpal/request', async (req, res) => {
  const problem = configError();
  if (problem) return res.status(503).json({ error: problem });
  const { plan, email } = req.body || {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!['monthly','yearly'].includes(plan)) return res.status(400).json({ error: 'طرح انتخاب‌شده معتبر نیست.' });
  if (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: 'ایمیل معتبر وارد کنید.' });
  const amountToman = price(plan);
  if (!amountToman || amountToman > 50000000) return res.status(503).json({ error: 'قیمت این طرح هنوز در تنظیمات سرور تعیین نشده است.' });
  const amountRial = amountToman * 10;
  const orderId = crypto.randomUUID();
  try {
    await pool.query(
      'INSERT INTO payment_orders(id,email,plan,amount_toman,amount_rial,status) VALUES($1,$2,$3,$4,$5,$6)',
      [orderId, cleanEmail, plan, amountToman, amountRial, 'pending']
    );
    const response = await fetch(gatewayBase + '/pg/v4/payment/request.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        merchant_id: merchantId, amount: amountRial,
        callback_url: baseUrl + '/api/payments/zarinpal/callback',
        description: plan === 'monthly' ? 'اشتراک ماهانه سندبان حرفه‌ای' : 'اشتراک سالانه سندبان حرفه‌ای',
        metadata: { email: cleanEmail, order_id: orderId }
      })
    });
    const payload = await response.json();
    const authority = payload?.data?.authority;
    if (!response.ok || payload?.data?.code !== 100 || !authority) {
      await pool.query("UPDATE payment_orders SET status='failed' WHERE id=$1", [orderId]);
      return res.status(502).json({ error: 'درگاه پرداخت درخواست را نپذیرفت. لطفاً بعداً تلاش کنید.' });
    }
    await pool.query('UPDATE payment_orders SET authority=$1 WHERE id=$2', [authority, orderId]);
    return res.json({ paymentUrl: startPayBase + encodeURIComponent(authority) });
  } catch (error) {
    await pool.query("UPDATE payment_orders SET status='failed' WHERE id=$1", [orderId]).catch(() => {});
    console.error('ZarinPal request failed:', error.message);
    return res.status(502).json({ error: 'ارتباط با درگاه پرداخت برقرار نشد.' });
  }
});
app.get('/api/payments/zarinpal/callback', async (req, res) => {
  const authority = typeof req.query.Authority === 'string' ? req.query.Authority : '';
  const status = req.query.Status;
  if (!pool || !merchantId || !licenseSecret || !authority || authority.length > 64) {
    return res.status(400).send('درخواست بازگشت پرداخت معتبر نیست.');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query('SELECT * FROM payment_orders WHERE authority=$1 FOR UPDATE', [authority]);
    const order = found.rows[0];
    if (!order) { await client.query('ROLLBACK'); return res.status(404).send('سفارش پرداخت پیدا نشد.'); }
    if (order.status === 'paid') {
      const license = makeLicense(order.id);
      await client.query('COMMIT');
      return res.type('html').send(resultPage(true, license, order.expires_at));
    }
    if (status !== 'OK') {
      await client.query("UPDATE payment_orders SET status='failed' WHERE id=$1 AND status='pending'", [order.id]);
      await client.query('COMMIT');
      return res.type('html').send(resultPage(false));
    }
    const verifyResponse = await fetch(gatewayBase + '/pg/v4/payment/verify.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ merchant_id: merchantId, amount: Number(order.amount_rial), authority })
    });
    const verified = await verifyResponse.json();
    const code = verified?.data?.code;
    if (!verifyResponse.ok || ![100,101].includes(code)) {
      await client.query("UPDATE payment_orders SET status='failed' WHERE id=$1", [order.id]);
      await client.query('COMMIT');
      return res.type('html').send(resultPage(false));
    }
    const duration = order.plan === 'yearly' ? 365 : 30;
    const existing = await client.query('SELECT expires_at FROM licenses WHERE order_id=$1', [order.id]);
    const expiry = existing.rows[0]?.expires_at || new Date(Date.now() + duration * 86400000);
    await client.query(
      "UPDATE payment_orders SET status='paid', ref_id=$1, paid_at=COALESCE(paid_at,NOW()), expires_at=$2 WHERE id=$3",
      [String(verified.data.ref_id || ''), expiry, order.id]
    );
    const license = makeLicense(order.id);
    await client.query(
      "INSERT INTO licenses(id,order_id,email,key_hash,expires_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(order_id) DO NOTHING",
      [crypto.randomUUID(), order.id, order.email, hashLicense(license), expiry]
    );
    await client.query('COMMIT');
    return res.type('html').send(resultPage(true, license, expiry));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('ZarinPal verification failed:', error.message);
    return res.status(502).send('تأیید پرداخت انجام نشد؛ شماره سفارش را برای پشتیبانی نگه دارید.');
  } finally { client.release(); }
});
app.post('/api/licenses/validate', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }), async (req, res) => {
  if (!pool) return res.status(503).json({ valid: false });
  const key = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey.trim().toUpperCase() : '';
  if (!/^SANAD(?:-[A-Z0-9]{4}){8}$/.test(key)) return res.status(400).json({ valid: false, error: 'قالب کد فعال‌سازی معتبر نیست.' });
  try {
    const result = await pool.query(
      "SELECT email,expires_at FROM licenses WHERE key_hash=$1 AND status='active' AND expires_at>NOW()",
      [hashLicense(key)]
    );
    if (!result.rowCount) return res.status(404).json({ valid: false, error: 'مجوز معتبر یا فعال پیدا نشد.' });
    return res.json({ valid: true, expiresAt: result.rows[0].expires_at });
  } catch { return res.status(500).json({ valid: false, error: 'بررسی مجوز ناموفق بود.' }); }
});
function resultPage(ok, license = '', expiresAt = '') {
  const body = ok
    ? '<h1>پرداخت با موفقیت تأیید شد</h1><p>اشتراک حرفه‌ای سندبان فعال شد. کد زیر را ذخیره کنید:</p><code>' + escapeHtml(license) + '</code><p>اعتبار تا: ' + escapeHtml(expiresAt ? new Date(expiresAt).toLocaleDateString('fa-IR') : '') + '</p><button onclick="navigator.clipboard.writeText(document.querySelector(\'code\').textContent)">کپی کد فعال‌سازی</button>'
    : '<h1>پرداخت تأیید نشد</h1><p>وجهی بابت اشتراک فعال نشده است. در صورت کسر وجه، با پشتیبانی درگاه پیگیری کنید.</p>';
  return '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>نتیجه پرداخت سندبان</title><style>body{background:#0b0b0d;color:#f7f4ed;font:16px Tahoma,Arial;display:grid;place-items:center;min-height:90vh;padding:20px}main{max-width:620px;background:#17171a;border:1px solid #806a3e;border-radius:18px;padding:28px;text-align:center}h1{color:#f0d99c}code{display:block;direction:ltr;overflow-wrap:anywhere;padding:16px;background:#090909;border-radius:9px;color:#f0d99c;font-size:18px}button{padding:12px 20px;background:#d6b56d;border:0;border-radius:8px;margin-top:14px}</style><main>' + body + '<p><a style="color:#f0d99c" href="/">بازگشت به سندبان</a></p></main></html>';
}
const publicFiles = new Set(['index.html','manifest.webmanifest','icon.svg','sw.js','privacy.html','terms.html','payment.js','payment-config.js']);
app.get('/', (_req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/:file', (req, res, next) => {
  if (!publicFiles.has(req.params.file) || req.params.file === 'index.html') return next();
  res.sendFile(path.join(root, req.params.file));
});
app.use((_req, res) => res.status(404).json({ error: 'مسیر موردنظر پیدا نشد.' }));

initialize().then(() => app.listen(port, () => console.log('Sanadban server listening on ' + port)))
  .catch(error => { console.error('Startup failed:', error); process.exit(1); });
