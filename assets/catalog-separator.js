// Both checkers show the same choice. Never copy a heading or cell into the prompt.
(() => {
  'use strict';
  const labels={',':'Comma (,)',';':'Semicolon (;)','\t':'Tab'};
  window.askCatalogSeparator=(target,error,choose)=>{
    target.textContent=error.message;
    const group=document.createElement('span');
    group.className='actions';
    group.setAttribute('role','group');
    group.setAttribute('aria-label','Column separator');
    for (const sep of [...error.separators,null]) {
      const button=document.createElement('button');
      button.type='button';
      button.className='textlink';
      button.textContent=sep===null?'Cancel':labels[sep];
      button.addEventListener('click',()=>{
        // A replacement, edit or reset removes the prompt and retires this choice.
        if (!target.contains(group)) return;
        target.replaceChildren();
        choose(sep);
      });
      group.append(button);
    }
    target.append(group);
    target.focus();
    target.scrollIntoView({block:'nearest'});
  };
})();
