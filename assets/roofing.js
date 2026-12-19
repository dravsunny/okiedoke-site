(() => {
  const el = id => document.getElementById(id);
  const next = el('next'), alternate = el('alternate'), reset = el('reset');
  const scenes = {
    start: {step:1, time:'Monday · 10 am', who:'Homeowner', subject:'Roof inspection request', copy:'“I’d like an estimate for a roof inspection. Afternoons work best.”', detail:'Alex · Sample address · Website form', next:['Run the example','receipt']},
    receipt: {step:2, time:'Monday · 10 am', who:'Alex’s inbox', subject:'Request received', copy:'“Hi Alex, thanks for your request. We’ve received your details and will be in touch about the inspection.”', detail:'The email uses your business name. Alex can reply directly to you.', next:['See the roofer’s alert','alert']},
    alert: {step:3, time:'Monday · 10 am', who:'Roofer’s inbox', subject:'New inspection request', copy:'Open the private request to email Alex about an afternoon visit. Then mark it contacted.', detail:'An email alone won’t stop the follow-up. Choose what happens next.', next:['I contacted Alex','contacted'], alt:['Leave it open for two days','waiting']},
    contacted: {step:4, time:'Wednesday · 10 am', who:'Marked contacted', subject:'Follow-up stopped', copy:'Alex gets no two-day email. You arrange the visit directly.', detail:'Your Monday summary shows how many requests still need a response.', next:['Check pilot fit','pilot'], alt:['Try leaving it open','waiting']},
    waiting: {step:4, time:'Wednesday · 10 am', who:'Still open', subject:'One follow-up is due', copy:'After two days, Alex can receive one email asking if help is still needed. Sending limits and opt-outs apply.', detail:'Alex is still on your waiting list. The reminder doesn’t book a visit.', next:['Check pilot fit','pilot'], alt:['Try marking it contacted','contacted']},
  };
  let current;
  function render(id, focus = true) {
    if (id === 'pilot') {
      const title = document.querySelector('#pilot h2');
      if (location.hash !== '#pilot') history.pushState(null, '', '#pilot');
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'start'});
      return;
    }
    current = scenes[id];
    for (const key of ['time','who','subject','copy','detail']) el(key).textContent = current[key];
    el('progress').textContent = 'Step ' + current.step + ' of 4';
    next.textContent = current.next[0];
    alternate.hidden = !current.alt;
    alternate.textContent = current.alt ? current.alt[0] : '';
    reset.hidden = current.step === 1;
    if (focus) {
      el('subject').focus({preventScroll:true});
      el('sim').scrollIntoView({block:'nearest'});
    }
  }
  next.addEventListener('click', () => render(current.next[1]));
  alternate.addEventListener('click', () => render(current.alt[1]));
  reset.addEventListener('click', () => render('start'));
  const demoLink=el('demo-link'),copyDemo=el('copy-demo');
  copyDemo.hidden=false;
  copyDemo.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(demoLink.defaultValue);
      el('copy-feedback').textContent='Public demo link copied.';
    } catch {
      demoLink.focus();
      demoLink.select();
      el('copy-feedback').textContent='Link selected. Use Copy on your device.';
    }
  });
  render('start', false);
  el('sim').hidden = false;
  el('tour').hidden = true;

  const responder = el('responder');
  const choices = {
    owner: ['I handle callbacks myself.', 'Open each request when you’re off the roof. After calling or emailing, mark it contacted.'],
    office: ['Our office handles callbacks.', 'Choose a person to check the alert inbox and mark each request contacted after replying.'],
    shared: ['We take turns handling callbacks.', 'Agree who checks the inbox each shift. Check the current status before calling to avoid a second callback.'],
    unassigned: ['We haven’t decided who handles callbacks.', 'Choose one person to check the inbox before the pilot starts. You can ask about setup now.'],
    prospects: ['', 'This pilot is for crews already receiving estimate requests.']
  };
  function updateFit() {
    const [answer, tip] = choices[responder.value] || ['', 'Your choice stays on this page unless you send the draft.'];
    const mismatch = responder.value === 'prospects';
    el('advice').textContent = tip;
    el('ask').hidden = mismatch;
    el('mismatch').hidden = !mismatch;
    const body = [
      'Hi Okiedoke,', '',
      'Is there space in the US roofing pilot? Please confirm the start date, when the $29 monthly price begins after the 30 free days and how to cancel.',
      ...(answer ? ['', answer] : []), '',
      'Business and state', '', 'Website', '',
      'About how many online estimate requests we get each week', '',
      'Good times for a 15-minute setup call and my time zone'
    ].join('\r\n');
    el('brief').href = 'mailto:hello@okiedoke.design?subject=Lead%20Catcher%20roofing%20pilot&body=' + encodeURIComponent(body);
  }
  responder.addEventListener('change', updateFit);
  window.addEventListener('pageshow', updateFit);
  updateFit();
  el('handoff').hidden = false;
})();
