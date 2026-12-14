(() => {
  const byId = id => document.getElementById(id);
  const menu = byId('menu'), toggle = byId('menu-toggle');
  const mobile = matchMedia('(max-width:850px)');
  function setMenu(open) {
    menu.hidden = mobile.matches && !open;
    toggle.hidden = !mobile.matches;
    toggle.parentElement.classList.toggle('is-mobile', mobile.matches);
    toggle.setAttribute('aria-expanded', String(open && mobile.matches));
    toggle.textContent = open ? 'Close' : 'Menu';
  }
  toggle.addEventListener('click', () => setMenu(menu.hidden));
  document.addEventListener('click', event => {
    if (event.target !== toggle && !menu.hidden && mobile.matches) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden && mobile.matches) {
      setMenu(false);
      toggle.focus();
    }
  });
  mobile.addEventListener('change', () => setMenu(false));
  setMenu(false);

  const rates = {
    USD: { website: 500, managed: 750, basic: 99, web: 199, growth: 399 },
    AUD: { website: 750, managed: 1100, basic: 149, web: 299, growth: 599 }
  };
  const project = byId('project'), market = byId('market'), plan = byId('plan');
  function estimate() {
    const prices = rates[market.value];
    const setup = prices[project.value], care = prices[plan.value];
    const money = amount => market.value + ' ' + amount.toLocaleString('en-US');
    byId('setup').textContent = money(setup);
    byId('deposit').textContent = money(setup / 2);
    byId('monthly').textContent = money(care);
    byId('total').textContent = money(setup + 6 * care);
    const body = [
      'Hello Okiedoke,', '',
      'Please confirm the scope and price for ' + project.selectedOptions[0].text + ' with ' + plan.selectedOptions[0].text + '.',
      'Estimated base cost is ' + money(setup) + ' plus ' + money(care) + ' per month for at least six months.',
      'Estimated deposit ' + money(setup / 2) + ' (part of setup). Six-month minimum ' + money(setup + 6 * care) + ' before taxes or extras.', '',
      'My business and location', '', 'Current website, if any', '', 'What I need customers to be able to do', '', 'My preferred timing'
    ].join('\r\n');
    byId('brief').href = 'mailto:hello@okiedoke.design?subject=New%20project&body=' + encodeURIComponent(body);
  }
  byId('options').addEventListener('change', estimate);
  document.querySelectorAll('[data-project], [data-care]').forEach(link => {
    link.addEventListener('click', () => {
      if (link.dataset.project) project.value = link.dataset.project;
      if (link.dataset.care) plan.value = link.dataset.care;
      estimate();
    });
  });
  estimate();
  byId('options').hidden = false;
})();
