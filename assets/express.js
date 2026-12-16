// The finder suggests an existing package. It cannot place an order or open Stripe.
(() => {
  const finder = document.querySelector('.picker');
  if (!finder) return;
  const service = finder.dataset.type;
  const options = {
    excel: { units: 'Number of sheets', limits: [1, 3, 6], tasks: ['Fix formulas in one sheet', 'Build a tracker or dashboard', 'Build a workbook with a script'] },
    slides: { units: 'Number of slides', limits: [8, 15, 25], tasks: ['Design slides from my content', 'Include charts and a matching template', 'Add speaker notes and a reusable template'] },
    data: { units: 'Number of rows', limits: [500, 3000, 10000], tasks: ['Convert a file to Excel or CSV', 'Remove duplicates and tidy formatting', 'Merge files and add a summary'] },
    copy: { units: 'Number of products', limits: [5, 10, 10], tasks: ['Write short descriptions', 'Add SEO titles and five bullets each', 'Create full listings with titles, tags and bullets'] },
  };
  if (!options[service]) return;
  const {units, limits, tasks} = options[service];
  const task = finder.querySelector('.task');
  const unit = finder.querySelector('.unit select');
  const size = finder.querySelector('.size');
  const packages = ['basic','standard','premium'].map(tier =>
    document.querySelector('#packages .pk #' + service + '-' + tier));
  if (!unit || !task || !size || packages.some(p => !p)) return;
  const message = document.querySelector('#recommendation');
  const view = document.querySelector('#view');
  const save = document.querySelector('.download');
  const get = (el, sel) => el.querySelector(sel).textContent.trim();
  const measure = () => unit.selectedIndex === 1 ? 'Number of PDF pages' : units;
  const match = () => {
    let n = size.valueAsNumber;
    if (!Number.isSafeInteger(n) || n < 1) return -1;
    if (service === 'excel' && ((task.selectedIndex === 0 && n > 1) ||
        (task.selectedIndex === 1 && n > 3))) return -1;
    const max = unit.selectedIndex === 1 ? [5, 25, 60] : limits;
    return max.findIndex((limit, i) => n <= limit && i >= task.selectedIndex);
  };
  function suggest() {
    const scanned = service === 'data' && unit.selectedIndex === 2;
    finder.querySelector('.number').hidden = scanned;
    finder.querySelector('.what').textContent = measure();
    const index = scanned ? -1 : match();
    packages.forEach((p,i) => p.classList.toggle('suggested', i === index));
    if (scanned) {
      message.textContent = 'We can’t convert a scanned PDF. Please use a file with selectable text before ordering.';
      view.hidden = true;
      return;
    }
    if (index === -1) {
      const invalid = !Number.isSafeInteger(size.valueAsNumber) || size.valueAsNumber < 1;
      message.textContent = invalid ? 'Enter a whole number of 1 or more.' : 'This combination needs a scope check. Please ask us before paying.';
      size.setAttribute('aria-invalid', String(invalid));
      view.hidden = invalid;
      view.textContent = 'Ask about project scope';
      const body = ['Please check the scope before I order.', task.value, measure() + ' · ' + size.value].join('\r\n');
      view.href = 'mailto:hello@okiedoke.design?subject=' + encodeURIComponent('Express · ' + service + ' scope') + '&body=' + encodeURIComponent(body);
      return;
    }
    size.setAttribute('aria-invalid', 'false');
    const p = packages[index];
    const note = service === 'data' && unit.selectedIndex === 1 ? ' PDFs need selectable text. We can’t convert scans.' : '';
    message.textContent = get(p, 'h3') + ' · ' + get(p,'.price') + '.' + note;
    view.hidden = false;
    view.textContent = 'See what’s included ↓';
    view.href = '#' + p.id;
  }
  tasks.forEach(x => task.add(new Option(x,x)));
  if (service === 'data') unit.parentElement.hidden = false;
  size.addEventListener('input',suggest);
  for (const field of [task, unit]) field.addEventListener('change',suggest);
  suggest();
  finder.hidden = false;
  document.querySelector('.match').hidden = false;
  if (window.location.hash === '#match') finder.scrollIntoView();

  if (!window.URL.createObjectURL) return;
  save.hidden = false;
  save.addEventListener('click', () => {
    const required = Array.from(save.parentElement.querySelectorAll('li'), li => '- ' + li.textContent + '\n  ');
    const lines = [
      'OKIEDOKE EXPRESS   /   ' + document.querySelector('h1').textContent,
      'https://okiedoke.design' + window.location.pathname,
      '', 'Fill in one copy per project. Save a blank for the next one.',
      'This is a worksheet. It does not place an order.',
      '', 'Package purchased and quantity', '', 'What should the finished result do?', '',
      ...required, 'One example of a correct result', '',
      'Before sending', 'Only share material you have permission to use.',
      'No schoolwork, passwords, health records, IDs or financial account details.',
      'After payment, use the order subject on the return page.',
      'Send one email from your checkout address with your instructions and up to 20 files.',
      'Aim for 14 MB or less in attachments. The 20 MiB message limit includes email encoding.',
      'Ask about larger files before paying. Leave them out of your question.',
      'Delivery starts once we have everything we need.',
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], {type:'text/plain;charset=utf-8'}));
    a.download = 'okiedoke-' + service + '-brief.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
})();
