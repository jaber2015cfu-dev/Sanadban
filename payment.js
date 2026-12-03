(() => {
  const api = (window.SANADBAN_API_BASE || '').replace(/\/$/, '');
  const $ = id => document.getElementById(id);
  const format = n => new Intl.NumberFormat('fa-IR').format(n) + ' تومان';
  const message = (text, error = false) => {
    const el = $('paymentStatus');
    if (el) { el.textContent = text; el.style.color = error ? '#ff9b8f' : '#f0d99c'; }
  };
  const licenseInput = $('licenseKey');
  const savedLicense = localStorage.getItem('sanadban_license') || '';
  if (licenseInput && savedLicense) licenseInput.value = savedLicense;
  window.requirePremium = async function() {
    const key = localStorage.getItem('sanadban_license') || '';
    if (!key) throw new Error('برای این ابزار، اشتراک حرفه‌ای را خریداری و کد فعال‌سازی را وارد کنید.');
    const res = await fetch(api + '/api/licenses/validate', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({licenseKey:key})
    });
    const data = await res.json();
    if (!res.ok || !data.valid) throw new Error(data.error || 'مجوز حرفه‌ای معتبر نیست یا اعتبار آن پایان یافته است.');
  };
  $('activateLicense')?.addEventListener('click', async () => {
    const key = licenseInput.value.trim().toUpperCase();
    if (!key) { message('کد فعال‌سازی را وارد کنید.', true); return; }
    localStorage.setItem('sanadban_license', key);
    try {
      await window.requirePremium();
      $('licenseStatus').textContent = 'اشتراک حرفه‌ای معتبر است و ابزارهای پیشرفته فعال شدند.';
      message('اشتراک حرفه‌ای با موفقیت فعال شد.');
    } catch (e) {
      localStorage.removeItem('sanadban_license');
      $('licenseStatus').textContent = e.message;
      $('licenseStatus').style.color = '#ff9b8f';
    }
  });
  async function loadPlans() {
    try {
      const res = await fetch(api + '/api/plans');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'دریافت تعرفه‌ها ناموفق بود.');
      $('monthlyPrice').textContent = data.plans.monthly.enabled ? format(data.plans.monthly.priceToman) : 'به‌زودی';
      $('yearlyPrice').textContent = data.plans.yearly.enabled ? format(data.plans.yearly.priceToman) : 'به‌زودی';
      document.querySelectorAll('[data-buy-plan]').forEach(btn => {
        btn.disabled = !data.plans[btn.dataset.buyPlan].enabled;
      });
    } catch (e) {
      message('سرویس پرداخت هنوز روی میزبان فعال نشده است. راه‌اندازی Cloudflare و اتصال پایگاه داده D1 لازم است.', true);
      document.querySelectorAll('[data-buy-plan]').forEach(btn => btn.disabled = true);
    }
  }
  document.querySelectorAll('[data-buy-plan]').forEach(btn => btn.addEventListener('click', async () => {
    const email = $('buyerEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      message('ایمیل معتبر وارد کنید.', true); $('buyerEmail').focus(); return;
    }
    btn.disabled = true; message('در حال اتصال امن به درگاه…');
    try {
      const res = await fetch(api + '/api/payments/zarinpal/request', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({plan: btn.dataset.buyPlan, email})
      });
      const data = await res.json();
      if (!res.ok || !data.paymentUrl) throw new Error(data.error || 'ساخت درخواست پرداخت ناموفق بود.');
      location.assign(data.paymentUrl);
    } catch (e) {
      message(e.message || 'خطا در ایجاد پرداخت.', true); btn.disabled = false;
    }
  }));
  loadPlans();
})();
