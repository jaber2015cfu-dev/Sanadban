# استقرار سندبان روی Cloudflare بدون کارت بانکی

این مسیر جایگزین سرویس پولی Render است. میزبانی Pages و API با Pages Functions و دیتابیس با D1 انجام می‌شود. پلن رایگان Cloudflare محدودیت مصرف دارد؛ رایگان بودن به معنی ظرفیت نامحدود یا تضمین سرویس تجاری نیست.

## ۱) ساخت Pages
1. در Cloudflare ثبت‌نام کن و وارد داشبورد شو.
2. Workers & Pages → Create application → Pages → Connect to Git.
3. مخزن `jaber2015cfu-dev/Sanadban` و شاخه `feature/cloudflare-free-deploy` را انتخاب کن.
4. Framework preset را روی None بگذار، Build command را خالی بگذار و Build output directory را `/` یا `.` مطابق گزینه داشبورد قرار بده. پروژه خروجی build جداگانه ندارد.
5. Deploy را بزن.

## ۲) ساخت دیتابیس D1
1. Workers & Pages → D1 SQL Database → Create database؛ نام: `sanadban-db`.
2. فایل `cloudflare/schema.sql` را در Console دیتابیس اجرا کن.
3. Pages project → Settings → Functions → D1 database bindings → Add binding:
   - Variable name: `SANADBAN_DB`
   - D1 database: `sanadban-db`
   سپس Save و یک بار Redeploy کن.

## ۳) متغیرهای محیطی
در Pages project → Settings → Variables and Secrets این مقادیر را اضافه کن (برای Production و در صورت نیاز Preview):
- `ZARINPAL_MERCHANT_ID`: شناسه پذیرنده زرین‌پال
- `ZARINPAL_SANDBOX`: مقدار `true` برای تست؛ پس از تأیید پذیرنده و تست موفق، `false`
- `LICENSE_SECRET`: یک مقدار تصادفی محرمانه حداقل ۳۲ نویسه؛ فقط در بخش Secret ثبت شود
- `MONTHLY_PRICE_TOMAN`: قیمت ماهانه به تومان
- `YEARLY_PRICE_TOMAN`: قیمت سالانه به تومان
- `PUBLIC_BASE_URL`: آدرس HTTPS پروژه Pages، مانند `https://نام-پروژه.pages.dev`

پس از افزودن متغیرها Redeploy کن. هرگز Merchant secret یا LICENSE_SECRET را در GitHub یا پیام عمومی قرار نده.

## ۴) بررسی
- باز کردن `/api/health` باید `{"ok":true,"database":true}` برگرداند.
- `/api/plans` باید تعرفه‌ها را نشان دهد.
- ابتدا پرداخت را در حالت Sandbox آزمایش کن؛ فقط بعد از دریافت تأیید پذیرنده و بررسی تنظیمات، حالت واقعی را فعال کن.

## محدودیت‌ها
- Cloudflare Workers/Pages Free و D1 دارای سقف مصرف‌اند و ممکن است با تغییر سیاست ارائه‌دهنده تغییر کنند.
- این نسخه به‌جای PostgreSQL از D1/SQLite استفاده می‌کند.
- پیش از فروش عمومی، تست پرداخت، callback، تمدید و بازیابی مجوز و سیاست پشتیبان‌گیری را کامل انجام بده.
