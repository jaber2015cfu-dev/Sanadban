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