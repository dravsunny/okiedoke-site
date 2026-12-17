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
  const goal = byId('goal');
  function estimate() {
    const prices = rates[market.value];
    const setup = prices[project.value], care = prices[plan.value];
    const money = amount => market.value + ' ' + amount.toLocaleString('en-US');
    byId('setup').textContent = money(setup);
    byId('deposit').textContent = money(setup / 2);
    byId('monthly').textContent = money(care);
    byId('total').textContent = money(setup + 6 * care);
    const managed = project.value === 'managed';
    byId('website-guide').hidden = managed || market.value !== 'USD';
    byId('pilot-option').hidden = !managed || market.value !== 'USD';
    const body = [
      'Hello Okiedoke,', '',
      'Could you confirm the scope and cost of ' + (managed ? 'Managed Lead Catcher' : 'a business website') + ' with ' + plan.selectedOptions[0].text + '?',
      goal.value ? 'I want customers to be able to ' + goal.selectedOptions[0].text.toLowerCase() + '.' : 'I’d like help choosing how customers should get in touch.',
      '', 'My business and location', '', 'Current website, if any', '',
      managed ? 'Who handles requests today' : 'What I’d like to change', '',
      'My estimate includes ' + money(setup) + ' for setup, with a ' + money(setup / 2) + ' deposit, plus ' + money(care) + ' per month for at least six months.',
      'Six-month minimum ' + money(setup + 6 * care) + ' before taxes or extras.'
    ].join('\r\n');
    byId('brief').href = 'mailto:hello@okiedoke.design?subject=' + encodeURIComponent('New project - ' + project.selectedOptions[0].text) + '&body=' + encodeURIComponent(body);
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
  window.addEventListener('pageshow', estimate);
  byId('options').hidden = false;
})();
