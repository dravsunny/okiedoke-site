(() => {
  const el = id => document.getElementById(id);
  const next = el('next'), alternate = el('alternate'), reset = el('reset');
  const scenes = {
    start: {step:1, time:'Monday · 10 am', who:'Homeowner', subject:'Roof inspection request', copy:'“I’d like an estimate for a roof inspection. Afternoons work best.”', detail:'Alex · Sample address · Website form', next:['Run the example','receipt']},
    receipt: {step:2, time:'Monday · 10 am', who:'Alex’s inbox', subject:'Request received', copy:'“Hi Alex, thanks for your request. We’ve received your details and will be in touch about the inspection.”', detail:'The email uses your business name. Alex can reply directly to you.', next:['See the roofer’s alert','alert']},
    alert: {step:3, time:'Monday · 10 am', who:'Roofer’s inbox', subject:'New inspection request', copy:'Alex is available in the afternoons. You can reply to the alert, then open the request and mark it contacted.', detail:'Replying alone does not stop the follow-up. Try either path below.', next:['Mark contacted','contacted'], alt:['Leave it open for two days','waiting']},
    contacted: {step:4, time:'Wednesday · 10 am', who:'Marked contacted', subject:'Follow-up stopped', copy:'Alex gets no two-day email. The roofer handles the next step directly.', detail:'The Monday summary helps you review requests. Mark a job done only after completing the work.', next:['Try leaving it open','waiting'], alt:['See pilot details','pilot']},
    waiting: {step:4, time:'Wednesday · 10 am', who:'Still open', subject:'One follow-up is due', copy:'After two days, Alex can receive one email checking whether help is still needed. Sending limits and opt-outs apply.', detail:'A reminder doesn’t book the visit. Check the request and contact Alex directly.', next:['Try marking it contacted','contacted'], alt:['See pilot details','pilot']},
  };
  let current;
  function render(id, focus = true) {
    if (id === 'pilot') {
      const title = document.querySelector('#pilot h2');
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      window.location.hash = 'pilot';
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
    if (focus) el('subject').focus({preventScroll:true});
  }
  next.addEventListener('click', () => render(current.next[1]));
  alternate.addEventListener('click', () => render(current.alt[1]));
  reset.addEventListener('click', () => render('start'));
  render('start', false);
  el('sim').hidden = false;
  el('tour').hidden = true;
})();
