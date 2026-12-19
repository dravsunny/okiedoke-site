// This public note works independently of the file comparison.
(() => {
  'use strict';
  const button=document.getElementById('copy-question');
  const note=document.getElementById('question-body');
  const status=document.getElementById('question-status');
  button.addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(note.textContent);
      status.textContent='Question copied. Paste it into an email to hello@okiedoke.design.';
    } catch {
      const selection=window.getSelection();
      selection?.selectAllChildren(note);
      status.textContent=selection?.toString()?'Question selected. Copy it from your browser menu.':'Select and copy the question above.';
    }
  });
  button.hidden=false;
})();
