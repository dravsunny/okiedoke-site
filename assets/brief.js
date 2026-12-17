// Use the same text as the email link, even when the visitor uses webmail.
(() => {
  const link = document.getElementById('brief');
  const panel = document.getElementById('draft');
  const subject = document.getElementById('draft-subject');
  const body = document.getElementById('draft-body');
  const status = document.getElementById('copy-result');
  const refresh = () => {
    const params = new URL(link.href).searchParams;
    subject.textContent = params.get('subject') || '';
    body.value = params.get('body') || '';
    status.textContent = '';
    panel.hidden = !body.value;
  };
  new MutationObserver(refresh).observe(link, { attributes: true, attributeFilter: ['href'] });
  refresh();
  document.getElementById('copy-draft').addEventListener('click', async () => {
    const text = body.value;
    try {
      await navigator.clipboard.writeText(text);
      if (text === body.value) status.textContent = 'Draft copied. Paste it into your email app.';
    } catch {
      if (text !== body.value) return;
      body.focus();
      body.select();
      status.textContent = 'Text selected. Use Copy on your device.';
    }
  });
})();
