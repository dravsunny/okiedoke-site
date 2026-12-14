'use strict';
(() => {
  const copy = document.getElementById('copy');
  const link = document.getElementById('share');
  const status = document.getElementById('copied');
  const transcript = document.getElementById('transcript');
  if (location.hash === '#transcript') transcript.open = true;
  document.querySelector('a[href="#transcript"]').addEventListener('click', () => { transcript.open = true; });
  link.addEventListener('click', () => link.select());
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    // Always use the public canonical URL. Never copy the current query, fragment or any file.
    try {
      await navigator.clipboard.writeText(document.querySelector('link[rel="canonical"]').href);
      status.textContent = 'Guide link copied.';
    } catch {
      link.focus();
      link.select();
      status.textContent = 'The link is selected. Use Copy on your device.';
    }
  });
})();
