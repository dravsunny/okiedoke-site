(() => {
  'use strict';
  const api=window.CatalogCheck;
  if (!api) return;
  const byId=id=>document.getElementById(id);
  const [sku,price,workspace,source,file,merge,all]=['sku','price','workspace','source','file','merge','all'].map(byId);
  const question=byId('question'), frequency=byId('frequency');
  const feedback=byId('example-feedback'), fallback=byId('example-link');
  // Always share the public fixture, never the current URL, columns or report.
  const exampleURL='https://okiedoke.design/express/catalog-checker/#example';
  let data=null, result=null, generation=0, demo=false;
  const fmt=n=>n.toLocaleString('en-US');
  function clear({keepRows=false}={}) {
    generation++;
    result=data=null;
    demo=false;
    feedback.textContent='';
    fallback.hidden=true;
    byId('contact').hidden=true;
    for (const id of ['status','scope','advice','limits','sourceLabel']) byId(id).textContent='';
    byId('error').textContent='';
    file.value='';
    if (!keepRows) source.value='';
    sku.replaceChildren();
    price.replaceChildren();
    byId('findings').replaceChildren();
    byId('worked').open=false;
    resetQuestion();
    workspace.hidden=byId('detail').hidden=true;
    merge.checked=false;
    all.value='';
  }
  function warn(message) {
    byId('error').textContent=message;
    byId('contact').hidden=false;
    byId('error').focus();
  }
  function save(name,text,format='text/plain') {
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:format+';charset=utf-8'}));
    link.download=name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  }
  function resetQuestion() {
    question.hidden=true;
    question.open=false;
    frequency.selectedIndex=0;
    byId('preview').textContent='';
    byId('draft').href='mailto:hello@okiedoke.design';
  }
  function preview() {
    const format=!!result?.orderNote;
    const makeNote=format?api.formatQuestion:api.question;
    const note=result&&!demo?makeNote(result,merge.checked?all.valueAsNumber:null,frequency.selectedIndex):'';
    if (!note) return resetQuestion();
    question.hidden=false;
    byId('question-label').textContent=format?'Ask about file requirements':'Check the fit before paying';
    byId('question-info').textContent=format?'Review this format question before sending. It shares a size range and the frequency you choose.':'Use this note with your team or ask us about one batch. Each new batch is a separate purchase.';
    byId('preview').textContent=note;
    const subject=format?'Catalog file scope':'Catalog batch question';
    byId('draft').href='mailto:hello@okiedoke.design?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(note);
  }
  function recommend() {
    if (!result) return;
    byId('allLabel').hidden=!merge.checked;
    all.min=result.total+1;
    const route=api.route(result,merge.checked?all.valueAsNumber:null);
    const info=byId('scope'), next=byId('package');
    next.href='/express/data-cleanup/#packages';
    next.target='_blank';
    next.setAttribute('aria-describedby','new-tab');
    byId('new-tab').hidden=true;
    next.textContent='Compare all packages';
    next.hidden=route==='invalid'||route==='larger'||!!result.orderNote;
    all.setAttribute('aria-invalid',String(route==='invalid'));
    byId('brief').hidden=byId('brief-note').hidden=demo||!['standard','premium'].includes(route);
    preview();
    const self=route==='source'||route==='clear';
    byId('help-title').textContent=merge.checked?'Merging more files?':
      route==='source'?'Check the source first':route==='clear'?'Keep your report':'Want us to clean the file?';
    byId('advice').textContent=merge.checked?'Count every sheet you want to combine. Only the current file has been checked.':
      demo?'In the sample job, 8 rows became 7. One confirmed repeat was removed. The store still has 3 rows to review.':
      route==='source'?'Use the free report to confirm codes, variants and prices with your supplier. Paid cleanup can’t supply missing facts or decide which price is right.':
      route==='clear'?'No follow-up is needed for the selected checks. Review store requirements before importing.':
      'Use the report to fix these rows yourself, or tell us which repeats to remove and how to format the file. You choose the prices. We return a spreadsheet or CSV and a change log.';
    if (route==='invalid') {
      info.textContent='Include this file plus the rows from the other files. Enter at least '+fmt(result.total+1)+' rows.';
      return;
    }
    if (result.orderNote) {
      if (!self||!question.hidden) {
        byId('help-title').textContent='Check the file before paying';
        byId('advice').textContent='You can still download your free report. No order has been placed.';
      }
      info.textContent=(route==='larger'?'Over 10,000 rows. Check the total with us first. ':'')+result.orderNote;
      if (!self&&question.hidden) {
        next.textContent='Ask about file requirements';
        next.href=byId('contact').href;
        next.removeAttribute('target');
        next.removeAttribute('aria-describedby');
        next.hidden=false;
      }
      return;
    }
    if (route==='larger') {
      info.textContent='Over 10,000 rows. Please check scope before paying.';
      if (demo) info.textContent+=' Check your own file to prepare a question.';
      return;
    }
    byId('new-tab').hidden=false;
    if (self) {
      info.textContent=route==='clear'?'Keep your report for the next export.':'You can review these flags for free.';
      next.textContent='Compare options for separate formatting work';
      return;
    }
    const premium=route==='premium';
    info.textContent=(premium?'Premium · $120 USD · 4 days':'Standard · $60 USD · 3 days')+' after we receive everything. '+(merge.checked?'Includes merging and a summary.':premium?'Includes a summary.':'For one file and one sheet.');
    next.textContent='Review '+(premium?'Premium':'Standard')+' details →';
    next.href='/express/data-cleanup/#data-'+(premium?'premium':'standard');
  }
  function recordList(refs) {
    return (refs.length===1?'Record ':'Records ')+refs.slice(0,10).join(', ')+
      (refs.length>10?' and '+fmt(refs.length-10)+' more in the report':'');
  }
  function update() {
    result=null;
    resetQuestion();
    byId('detail').hidden=true;
    const list=byId('findings'), status=byId('status');
    list.replaceChildren();
    // A pending choice must not become column zero through Number('').
    const priceIndex=price.value===''?null:Number(price.value);
    byId('column-help').textContent=priceIndex===null?
      'Compare one price at a time. A blank sale price can mean the item isn’t on sale.':
      priceIndex===-1?'Price checks are off. Choose a column to include them.':'Change a column to update the results.';
    try {result=api.inspect(data,Number(sku.value),priceIndex);}
    catch (e) {status.textContent=e.message;return;}
    status.textContent=result.count?fmt(result.count)+' of '+fmt(result.total)+' '+(result.total===1?'row':'rows')+' to review':'No flags across '+fmt(result.total)+' '+(result.total===1?'row':'rows');
    for (const x of result.results) {
      const block=document.createElement('div'), name=document.createElement('h3'), detail=document.createElement('p');
      name.textContent=x.title;
      block.append(name);
      const addRefs=text=>{
        const refs=document.createElement('p');
        refs.className='refs';
        refs.textContent=text;
        block.append(refs);
      };
      if (x.groups) {
        x.groups.slice(0,3).forEach((refs,i)=>addRefs('Set '+(i+1)+': '+recordList(refs)));
        if (x.groups.length>3) addRefs('See all '+fmt(x.groups.length)+' sets in the report.');
      } else addRefs(recordList(x.refs));
      detail.textContent=x.detail;
      block.append(detail);
      list.append(block);
    }
    const skipped=result.results.filter(x=>['missing','price'].includes(x.code)).reduce((sum,x)=>sum+x.refs.length,0);
    byId('limits').textContent=(skipped?'Missing or unclear prices excluded from comparison: '+fmt(skipped)+'. ':'')+(result.checksPrice?'':'Price checks skipped. ')+(result.empty?'Blank lines skipped: '+fmt(result.empty)+'. ':'')+
      (result.count?'A record can appear in more than one check. ':'')+'Review variants and store requirements separately. This does not validate an import.';
    byId('detail').hidden=false;
    recommend();
  }
  function open(text,isSample,filename,separator) {
    try {data=api.parse(text,filename,separator);}
    catch(e){
      if (e.separators && window.askCatalogSeparator) {
        window.askCatalogSeparator(byId('error'),e,choice=>{
          clear();
          if (choice===null) return (filename?byId('pick'):source).focus();
          if (!open(text,false,filename,choice) && !filename) source.value=text;
        });
      } else warn(e.separators?'Use simple headings without extra punctuation and check the table again.':e.message);
      return false;
    }
    demo=isSample;
    byId('reset').textContent=demo?'Check your own CSV':'Start over';
    source.value='';
    byId('sourceLabel').textContent=(demo?'Example':'Your file')+' · '+fmt(data.rows.length)+' data '+(data.rows.length===1?'row':'rows');
    byId('exampleDownload').hidden=byId('worked').hidden=!demo;
    const suggested=api.columns(data.header);
    // A mixed heading such as "Price, EUR" needs an explicit price choice.
    if (separator && suggested.price===-1) suggested.price=null;
    for (const control of [sku,price]) {
      if (control===price && suggested.price===null) control.add(new Option('Choose a price column',''));
      control.add(new Option(control===sku?'Choose a column':'Skip price checks','-1'));
      data.header.forEach((h,i)=>control.add(new Option((i+1)+' · '+(h.trim().slice(0,85)||'Untitled'),String(i))));
      control.value=String(suggested[control.id]??'');
    }
    workspace.hidden=false;
    update();
    byId('file-heading').focus({preventScroll:true});
    workspace.scrollIntoView({block:'start'});
    return true;
  }
  byId('start').hidden=byId('paste').hidden=false;
  byId('pick').addEventListener('click',()=>file.click());
  file.addEventListener('change',async()=>{
    const [f]=file.files;
    if (!f) return;
    clear();
    const request=generation;
    if (f.size>api.limit) return warn('Choose a CSV or TSV up to 5 MiB. No file has been sent.');
    if (!/\.(csv|tsv|txt)$/i.test(f.name)) return warn('Choose a UTF-8 CSV or TSV file. In Excel, you can also copy the cells with their headings and paste them here.');
    try {
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
      if (request===generation) open(text,false,f.name);
    } catch {if (request===generation) warn('Could not read this file as UTF-8. Export a new UTF-8 CSV and try again.');}
  });
  function showSample() {clear();open(api.sample,true);}
  byId('sample').addEventListener('click',showSample);
  byId('copy-example').addEventListener('click',async()=>{
    const request=generation;
    fallback.hidden=true;
    feedback.textContent='';
    try {
      await navigator.clipboard.writeText(exampleURL);
      if(request===generation) feedback.textContent='Example link copied.';
    } catch {
      if(request!==generation) return;
      fallback.textContent=exampleURL;
      fallback.hidden=false;
      feedback.textContent='Select and copy the example link below.';
    }
  });
  source.addEventListener('input',()=>{
    // Typing takes priority over both a pending file read and a prior separator prompt.
    if (data || byId('error').hasChildNodes()) clear({keepRows:true});
    else generation++;
  });
  byId('read').addEventListener('click',()=>{
    const text=source.value;
    clear();
    if (!open(text,false)) source.value=text;
  });
  byId('reset').addEventListener('click',()=>{clear();byId('pick').focus();});
  for (const col of [sku,price]) col.addEventListener('change',update);
  merge.addEventListener('change',recommend);
  all.addEventListener('input',recommend);
  frequency.addEventListener('change',preview);
  byId('note').addEventListener('click',()=>{
    if (!question.hidden && result && !demo) save('catalog-question.txt',byId('preview').textContent);
  });
  byId('save').addEventListener('click',()=>{if (result) save((demo?'example-':'')+'catalog-review.txt',api.report(result));});
  byId('exampleDownload').addEventListener('click',()=>save('okiedoke-example.csv',api.sample,'text/csv'));
  byId('brief').addEventListener('click',()=>{if (result&&!demo) save('catalog-brief.txt',api.brief(result,merge.checked?all.valueAsNumber:null));});
  window.addEventListener('pagehide',clear);
  // Only initialize on arrival. A later fragment change must not replace a working file.
  if(location.hash==='#example') showSample();
})();
