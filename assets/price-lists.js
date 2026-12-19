(() => {
  'use strict';
  const csv=window.CatalogCheck, prices=window.PriceCompare;
  if (!csv||!prices) return;
  const id=s=>document.getElementById(s);
  const fmt=n=>n.toLocaleString('en-US');
  const pageSize=12;
  let result=null,demo=false,page=0,filtered=[];
  const lists=['earlier','new'].map(name=>{
    const root=id(name);
    return {root,name,file:id(name+'-file'),text:id(name+'-rows'),sku:id(name+'-sku'),price:id(name+'-price'),
      table:null,index:null,filename:'',version:0,state:root.querySelector('.state'),problem:root.querySelector('.problem')};
  });
  function focus(el) {
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'nearest'});
  }
  function warn(el,message) {
    el.textContent=message;
    focus(el);
  }
  function refresh() {
    const touched=lists.some(x=>x.table||x.text.value||x.file.value||x.state.textContent||x.problem.textContent);
    id('sample').hidden=touched;
    id('clear').hidden=!touched;
    id('ready').hidden=demo||!lists.every(x=>x.table);
  }
  function invalidate() {
    result=null;
    filtered=[];
    id('output').hidden=true;
    id('same').checked=false;
    id('problem').textContent='';
    id('values').checked=false;
    id('matches').replaceChildren();
    id('counts').replaceChildren();
    id('scope').removeAttribute('href');
    id('scope').removeAttribute('target');
    id('help').hidden=id('brief').hidden=id('format-help').hidden=true;
    for (const key of ['fit','range','guide-result','result-label','result-title','scope'])id(key).textContent='';
  }
  function discard(list) {
    list.version++;
    list.filename='';
    list.table=list.index=null;
    list.file.value=list.text.value=list.problem.textContent=list.state.textContent='';
    list.sku.replaceChildren();
    list.price.replaceChildren();
    list.root.querySelector('details').open=false;
    list.root.querySelector('.fields').hidden=true;
    list.root.querySelector('.source').hidden=false;
    invalidate();
    refresh();
  }
  function reset() {
    demo=false;
    for (const list of lists) discard(list);
    id('lists').hidden=false;
  }
  function startOver() {
    reset();
    id('lists').scrollIntoView({block:'start'});
    id('list-title').focus({preventScroll:true});
  }
  function install(list,text,filename='',separator) {
    let table;
    try {table=csv.parse(text,filename,separator);}
    catch (error){
      if (error.separators && window.askCatalogSeparator) {
        window.askCatalogSeparator(list.problem,error,choice=>{
          if (choice===null) {discard(list);focus(list.file);return;}
          install(list,text,filename,choice);
        });
      } else warn(list.problem,error.separators?'Use simple headings without extra punctuation and check the table again.':error.message);
      refresh();
      return;
    }
    if (table.header.length<2) {
      warn(list.problem,'Include both a product code column and a price column with headings.');refresh();return;
    }
    list.table=table;
    list.filename=filename;
    list.index=new Map(table.rows.map(row=>[row.n,row.cells]));
    const suggested=csv.columns(table.header);
    for (const field of ['sku','price']) {
      const select=list[field];
      select.replaceChildren(new Option('Choose a column',''));
      table.header.forEach((h,i)=>select.add(new Option((i+1)+' · '+(h.trim().slice(0,75)||'Untitled'),String(i))));
      select.value=suggested[field]>=0&&suggested[field]!==null?String(suggested[field]):'';
    }
    describe(list);
    list.file.value=list.text.value=list.problem.textContent='';
    list.root.querySelector('.source').hidden=true;
    list.root.querySelector('.fields').hidden=false;
    refresh();
    if (!demo) focus(list.sku.value&&!list.price.value?list.price:list.sku);
  }
  function describe(list) {
    const t=list.table;
    const hint=!list.sku.value||!list.price.value?'Choose your columns.':
      list.price.value===list.sku.value?'Choose different columns.':'Check your columns.';
    list.state.textContent=fmt(t.rows.length)+(t.rows.length===1?' data row':' data rows')+
      (t.empty?' · '+fmt(t.empty)+' empty records skipped':'')+' · '+hint;
  }
  async function loadFile(list) {
    const [file]=list.file.files;
    if (!file)return;
    discard(list);
    const version=list.version;
    list.state.textContent='Reading on this device…';
    refresh();
    function error(message) {
      list.state.textContent='';
      warn(list.problem,message);
      refresh();
    }
    if (file.size>csv.limit) return error('Choose a file up to 5 MiB.');
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) return error('Choose a UTF-8 CSV, TSV or text file. In Excel, you can also copy the cells with their headings and paste them below.');
    let text;
    try {text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
    catch {
      if(version===list.version)error('Unable to read this file. Export a UTF-8 CSV or TSV and try again.');
      return;
    }
    if (version!==list.version)return;
    list.state.textContent='';
    install(list,text,file.name);
  }

  function input(list) {
    return {table:list.table,sku:list.sku.selectedIndex-1,price:list.price.selectedIndex-1};
  }
  function compare() {
    if (!lists.every(x=>x.table))return;
    const inputs=lists.map(input);
    if (!demo&&!id('same').checked)return warn(id('problem'),'Check both price columns and confirm that the currency, unit and price type agree.');
    try {result=prices.compare(...inputs);}
    catch (error){invalidate();warn(id('problem'),error.message);return;}
    id('problem').textContent='';
    const {counts}=result,changed=counts.up+counts.down;
    id('result-label').textContent=(demo?'Example · ':'')+inputs.map((x,i)=>fmt(x.table.rows.length)+
      (i?' new':' earlier')+(x.table.rows.length===1?' row':' rows')).join(' · ');
    const paired=changed+counts.same;
    id('result-title').textContent=paired?fmt(changed)+(changed===1?' price change':' price changes'):'No prices could be paired';
    id('again').textContent=demo?'Compare my own lists':'Clear and start over';
    id('counts').replaceChildren();
    for (const [kind,name] of Object.entries(prices.names)) {
      const group=document.createElement('div'),term=document.createElement('dt'),value=document.createElement('dd');
      term.textContent=name;
      value.textContent=fmt(counts[kind]);
      group.append(term,value);
      id('counts').append(group);
    }
    id('guide-result').textContent=demo?
      'The mug fell from $18 to $16. The book rose from $14 to $17. Check new records 6 and 7 before deciding which towel price to keep.':
      'Compared '+fmt(paired)+(paired===1?' exact match.':' exact matches.')+
      (counts.hold?' Resolve review groups before making changes.':'')+
      (counts.added||counts.absent?' A code in one list alone may be missing from the other export.':'');
    id('values').checked=demo;
    id('filter').value='all';
    applyFilter();
    id('help').hidden=demo;
    if (!demo) {
      const plan=prices.mergePlan(lists.map(x=>({
        rows:x.table.rows.length,filename:x.filename,orderNote:x.table.orderNote
      })));
      const fit=id('fit');
      fit.replaceChildren();
      const messages=plan.ready?[
        'The review sheet is free. For one combined file with a change log and summary, Premium costs $120 USD for up to 10,000 rows across all files. Allow four days after we have the files and instructions.',
        'Keep your originals. Give each copy a different name. You decide which prices to keep and handle the import.'
      ]:plan.notes;
      if (plan.ready && lists.some(list=>!list.filename)) {
        messages.unshift('A pasted list only includes the rows you copied. Before paying, confirm the row count and column positions in both complete files.');
      }
      for(const message of messages) {
        const paragraph=document.createElement('p');
        paragraph.textContent=message;
        fit.append(paragraph);
      }
      const link=id('scope');
      link.href=plan.ready?'/express/data-cleanup/#data-premium':'#lists';
      link.textContent=plan.ready?'See Premium details ↗':'Return to the two lists';
      link.target=plan.ready?'_blank':'_self';
      id('brief').hidden=!plan.ready;
      id('format-help').hidden=plan.ready;
    }
    id('output').hidden=false;
    id('result-title').focus({preventScroll:true});
    id('output').scrollIntoView({block:'start'});
  }
  function applyFilter() {
    if (!result)return;
    const filter=id('filter').value;
    filtered=result.items.filter(({kind})=>filter==='all'||filter===kind||(filter==='changed'&&['up','down'].includes(kind)));
    page=0;
    render();
  }
  function detail(parent,value) {
    const line=document.createElement('bdi');
    line.textContent=value;
    parent.append(line);
  }
  function render() {
    if (!result)return;
    const start=page*pageSize,end=Math.min(start+pageSize,filtered.length);
    const body=id('matches');
    body.replaceChildren();
    for (const {kind,refs,issue} of filtered.slice(start,end)) {
      const row=body.insertRow(),heading=document.createElement('th');
      heading.scope='row';
      heading.textContent=prices.names[kind];
      row.dataset.kind=kind;
      if (issue)detail(heading,prices.reasons[issue]);
      const show=id('values').checked&&['up','down','same'].includes(kind);
      if (show)detail(heading,lists[0].index.get(refs[0][0])[result.inputs[0].sku-1]);
      row.append(heading);
      for(const [i,indices] of refs.entries()) {
        const cell=row.insertCell();
        cell.textContent=indices.length?indices.slice(0,5).map(n=>'#'+n).join(', ')+(indices.length>5?' + '+fmt(indices.length-5)+' more':''):'—';
        if(show)detail(cell,'Price '+lists[i].index.get(indices[0])[result.inputs[i].price-1]);
      }
    }
    id('range').textContent=filtered.length?'Groups '+fmt(start+1)+'–'+fmt(end)+' of '+fmt(filtered.length):'No groups in this view.';
    id('previous').disabled=page===0;
    id('next').disabled=end>=filtered.length;
    id('previous').parentElement.hidden=filtered.length<=pageSize;
  }
  function move(by) {
    page+=by;render();
    id('filter').focus({preventScroll:true});
    id('filter').scrollIntoView({block:'start'});
  }
  function sample() {
    if (id('sample').hidden)return;
    demo=true;
    id('lists').hidden=true;
    lists.forEach((x,i)=>install(x,prices.example[i]));
    compare();
  }
  for (const list of lists) {
    list.file.addEventListener('change',()=>loadFile(list));
    list.text.addEventListener('input',()=>{
      // Typing a replacement also cancels an outstanding file read.
      list.version++;
      list.problem.textContent=list.state.textContent='';
      refresh();
    });
    list.root.querySelector('.read').addEventListener('click',()=>{
      list.version++;
      invalidate();
      list.state.textContent='';
      install(list,list.text.value);
    });
    list.root.querySelector('.replace').addEventListener('click',()=>{discard(list);focus(list.file);});
    for(const element of [list.sku,list.price])element.addEventListener('change',()=>{
      invalidate();
      if(list.table)describe(list);
    });
  }
  function download(text,filename){
    const blob=new Blob([text],{type:'text/plain;charset=utf-8'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  }
  id('save').addEventListener('click',()=>{
    if(result)download(prices.report(result,demo),(demo?'example-':'')+'supplier-price-review.txt');
  });
  id('brief').addEventListener('click',()=>{
    if(result&&!demo&&!id('brief').hidden)download(prices.mergeBrief(result),'merge-worksheet.txt');
  });
  id('run').addEventListener('click',compare);
  id('choose').addEventListener('click',event=>{
    event.preventDefault();
    if(demo)reset();
    id('list-title').focus({preventScroll:true});
    id('lists').scrollIntoView({block:'start'});
  });
  id('same').addEventListener('change',()=>{if (!id('same').checked)invalidate();else id('problem').textContent='';});
  id('values').addEventListener('change',render);
  id('filter').addEventListener('change',applyFilter);
  id('previous').addEventListener('click',()=>move(-1));
  id('next').addEventListener('click',()=>move(1));
  for(const button of ['again','clear'])id(button).addEventListener('click',startOver);
  id('sample').addEventListener('click',sample);
  window.addEventListener('pagehide',reset);
  id('start').hidden=false;
  reset();
  if(location.hash==='#example')sample();
})();
