(() => {
  const api = (window.SANADBAN_API_BASE || '').replace(/\/$/, '');
  const $ = id => document.getElementById(id);
  const format = n => new Intl.NumberFormat('fa-IR').format(n) + ' تومان';
  const message = (text, error = false) => {
    const el = $('paymentStatus');
    if (el) { el.textContent = text; el.style.color = error ? '#ff9b8f' : '#f0d99c'; }
  };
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
      message('سرویس پرداخت هنوز روی میزبان فعال نشده است. برای فعال‌سازی، نسخه کامل را با Render مستقر کنید.', true);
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
