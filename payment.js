(() => {
  const api = (window.SANADBAN_API_BASE || '').replace(/\/$/, '');
  const $ = id => document.getElementById(id);
  const licenseInput = $('licenseKey');
  const savedLicense = localStorage.getItem('sanadban_license') || '';
  if (licenseInput && savedLicense) licenseInput.value = savedLicense;

  window.requirePremium = async function() {
    const key = localStorage.getItem('sanadban_license') || '';
    if (!key) throw new Error('برای استفاده از این ابزار، نسخه حرفه‌ای باید فعال شده باشد.');
    const res = await fetch(api + '/api/licenses/validate', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({licenseKey:key})
    });
    const data = await res.json();
    if (!res.ok || !data.valid) throw new Error(data.error || 'مجوز حرفه‌ای معتبر نیست.');
  };

  const purchaseButton = $('buyLifetime');
  const purchaseEmail = $('purchaseEmail');
  const paymentStatus = $('paymentStatus');
  if (purchaseButton) {
    fetch(api + '/api/plans').then(r => r.json()).then(data => {
      const plan = data?.plans?.lifetime;
      if (!plan?.enabled) {
        purchaseButton.disabled = true;
        paymentStatus.textContent = 'درگاه خرید دائمی هنوز از سمت سرور پیکربندی نشده است.';
      } else {
        purchaseButton.disabled = false;
        paymentStatus.textContent = 'قیمت خرید دائمی: ' + Number(plan.priceToman).toLocaleString('fa-IR') + ' تومان؛ فقط یک‌بار پرداخت.';
      }
    }).catch(() => {
      purchaseButton.disabled = true;
      paymentStatus.textContent = 'ارتباط با سرویس پرداخت برقرار نشد.';
    });
    purchaseButton.addEventListener('click', async () => {
      const email = (purchaseEmail?.value || '').trim();
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        paymentStatus.textContent = 'ایمیل معتبر وارد کنید تا کد مجوز برایتان صادر شود.';
        return;
      }
      purchaseButton.disabled = true;
      paymentStatus.textContent = 'در حال اتصال امن به درگاه پرداخت...';
      try {
        const response = await fetch(api + '/api/payments/zarinpal/request', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({plan:'lifetime', email})
        });
        const data = await response.json();
        if (!response.ok || !data.paymentUrl) throw new Error(data.error || 'ساخت درخواست پرداخت ناموفق بود.');
        window.location.assign(data.paymentUrl);
      } catch (error) {
        paymentStatus.textContent = error.message;
        purchaseButton.disabled = false;
      }
    });
  }

  $('activateLicense')?.addEventListener('click', async () => {
    const key = licenseInput.value.trim().toUpperCase();
    if (!key) {
      $('licenseStatus').textContent = 'کد فعال‌سازی را وارد کنید.';
      return;
    }
    localStorage.setItem('sanadban_license', key);
    try {
      await window.requirePremium();
      $('licenseStatus').textContent = 'نسخه حرفه‌ای روی این دستگاه فعال است.';
      $('licenseStatus').style.color = '#f0d99c';
    } catch (e) {
      localStorage.removeItem('sanadban_license');
      $('licenseStatus').textContent = e.message;
      $('licenseStatus').style.color = '#ff9b8f';
    }
  });
})();