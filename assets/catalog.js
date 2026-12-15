(() => {
  'use strict';
  const api=window.CatalogCheck;
  if (!api) return;
  const byId=id=>document.getElementById(id);
  const [sku,price,workspace,source,file,merge,all]=['sku','price','workspace','source','file','merge','all'].map(byId);
  let data=null, result=null, generation=0, demo=false;
  const fmt=n=>n.toLocaleString('en-US');
  function clear() {
    generation++;
    result=data=null;
    demo=false;
    byId('contact').hidden=true;
    for (const id of ['status','scope','advice','limits','sourceLabel']) byId(id).textContent='';
    byId('error').textContent='';
    file.value='';
    source.value='';
    sku.replaceChildren();
    price.replaceChildren();
    byId('findings').replaceChildren();
    byId('worked').open=false;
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
  function recommend() {
    if (!result) return;
    byId('allLabel').hidden=!merge.checked;
    all.min=result.total+1;
    const n=merge.checked?all.valueAsNumber:result.total;
    const info=byId('scope'), next=byId('package');
    next.href='/express/data-cleanup/#packages';
    next.textContent='Compare all packages';
    byId('brief').hidden=demo || (merge.checked && (!Number.isSafeInteger(n)||n<result.total+1||n>10000));
    byId('advice').textContent=demo?'Example only. Check your own file to make a brief.':
      result.count?'You can fix these yourself with the report. For duplicate removal and formatting, specify which rows to keep. We can flag missing information, but only you can supply the facts.':
        'No follow-up is needed for these checks. If you have a separate formatting or merge task, compare the options below.';
    if (merge.checked && (!Number.isSafeInteger(n)||n<result.total+1)) {
      info.textContent='Include this file plus the rows from the other files. Enter at least '+fmt(result.total+1)+' rows.';
      return;
    }
    if (n>10000) {
      info.textContent='Over 10,000 rows. Please check scope before paying.';
      next.href='mailto:hello@okiedoke.design?subject=Catalog%20cleanup%20scope';
      next.textContent='Ask about scope by email';
      return;
    }
    if (!result.count && !merge.checked) {
      info.textContent='Keep your report for the next export.';
      return;
    }
    const premium=merge.checked || n>3000;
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
    byId('detail').hidden=true;
    const list=byId('findings'), status=byId('status');
    list.replaceChildren();
    try {result=api.inspect(data,Number(sku.value),Number(price.value));}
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
  function open(text,isSample) {
    try {data=api.parse(text);}
    catch(e){warn(e.message);return false;}
    demo=isSample;
    source.value='';
    byId('sourceLabel').textContent=(demo?'Example':'Your file')+' · '+fmt(data.rows.length)+' data '+(data.rows.length===1?'row':'rows');
    byId('exampleDownload').hidden=byId('worked').hidden=!demo;
    const suggested=api.columns(data.header);
    for (const control of [sku,price]) {
      control.add(new Option(control===sku?'Choose a column':'Skip price checks','-1'));
      data.header.forEach((h,i)=>control.add(new Option((i+1)+' · '+(h.trim().slice(0,85)||'Untitled'),String(i))));
      control.value=String(suggested[control.id]);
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
    if (!/\.(csv|tsv|txt)$/i.test(f.name)) return warn('Save a UTF-8 CSV or TSV file first.');
    try {
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
      if (request===generation) open(text,false);
    } catch {if (request===generation) warn('Could not read this file as UTF-8. Export a new UTF-8 CSV and try again.');}
  });
  byId('sample').addEventListener('click',()=>{clear();open(api.sample,true);});
  byId('read').addEventListener('click',()=>{
    const text=source.value;
    clear();
    if (!open(text,false)) source.value=text;
  });
  byId('reset').addEventListener('click',()=>{clear();byId('pick').focus();});
  for (const col of [sku,price]) col.addEventListener('change',update);
  merge.addEventListener('change',recommend);
  all.addEventListener('input',recommend);
  byId('save').addEventListener('click',()=>{if (result) save((demo?'example-':'')+'catalog-review.txt',api.report(result));});
  byId('exampleDownload').addEventListener('click',()=>save('okiedoke-example.csv',api.sample,'text/csv'));
  byId('brief').addEventListener('click',()=>{if (result&&!demo) save('catalog-brief.txt',api.brief(result,merge.checked?all.valueAsNumber:null));});
  window.addEventListener('pagehide',clear);
})();
