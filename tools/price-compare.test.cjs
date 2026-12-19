// node --test tools/price-compare.test.cjs. Fictional product codes and prices only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const csv=require('../assets/catalog-engine.js'), p=require('../assets/price-compare.js');
function list(text) {
  const table=csv.parse(text);
  return {table,...csv.columns(table.header)};
}
const data=rows=>list('SKU,Price\n'+rows);
const compare=(a,b)=>p.compare(data(a),data(b));
const price=(a,b)=>compare('A,"'+a+'"','A,"'+b+'"').items[0];
const sum=x=>Object.values(x).reduce((a,b)=>a+b,0);
test('a decimal comma in a mixed heading cannot turn a price rise into two missing codes',()=>{
  for(const sep of [';','\t']){
    const priceList=value=>{
      const text='SKU'+sep+'Price, EUR\r\n00107'+sep+value+'\r\n';
      assert.throws(()=>csv.parse(text),e=>e.separators?.includes(sep));
      return {table:csv.parse(text,'',sep),sku:0,price:1};
    };
    const r=p.compare(priceList('12,99'),priceList('13,99'));
    assert.equal(r.counts.up,1);
    assert.equal(sum(r.counts),1);
    const brief=p.mergeBrief(r);
    assert.match(brief,/pasted/i);
    assert.doesNotMatch(brief+p.report(r),/00107|12,99|13,99|EUR/);
  }
});
test('preparing a merge respects both file limits and the combined limit',()=>{
  const input=(n,name,note='')=>({rows:n,filename:name,orderNote:note});
  const plan=(a,b)=>p.mergePlan([a,b]);
  const clean=input(5000,'Old.csv');
  assert.equal(plan(clean,input(5000,'new.csv')).ready,true);
  assert.equal(plan(input(6000,''),input(4000,'')).ready,true);
  assert.equal(plan(clean,input(5001,'new.csv')).ready,false);
  const same=plan(clean,input(4,'OLD.CSV'));
  assert.equal(same.ready,false);
  assert.match(same.notes.join(' '),/different names/i);
  assert.doesNotMatch(JSON.stringify(same),/old\.csv/i);
  assert.equal(plan(input(1,'re\u0301sume.csv'),input(1,'résume.csv')).ready,false);
  const rows='SKU,Price\nA,12';
  const a=csv.parse(rows,'store (2).csv'),b=csv.parse(rows,'items.tsv');
  const fix=plan(input(1,'store (2).csv',a.orderNote),input(1,'items.tsv',b.orderNote));
  assert.equal(fix.ready,false);
  assert.ok(fix.notes[0].includes('Earlier list') && fix.notes[0].includes(a.orderNote));
  assert.ok(fix.notes[1].includes('New list') && fix.notes[1].includes(b.orderNote));
  assert.doesNotMatch(JSON.stringify(fix),/store \(2\)|items\.tsv/);
  const hold=plan(clean,input(1,'new.csv',csv.parse('SKU,Price\n=X,12').orderNote));
  assert.equal(hold.ready,false);
  assert.match(hold.notes.join(' '),/before paying/);
});
test('a local merge worksheet gives record and column counts without supplier information',()=>{
  const pair=['9843.77','1759.23'].map(n=>({
    table:csv.parse('PROPRIETARY_SKU,HIDDEN_COST\nprivate_item,'+n,'PRIVATE_BATCH.csv'),sku:0,price:1}));
  const text=p.mergeBrief(p.compare(...pair));
  assert.doesNotMatch(text,/PROPRIETARY|hidden_cost|private|9843|1759/i);
  assert.match(text,/2 data rows/);
  assert.match(text,/SKU column 1.*price column 2/i);
  assert.match(text,/different names/i);
  assert.match(text,/conflicting/i);
});
test('sample exercises every outcome once and explains record positions',()=>{
  const r=p.compare(...p.example.map(list));
  assert.deepEqual(r.counts,{up:1,down:1,same:1,added:1,absent:1,hold:1});
  assert.deepEqual(r.items.find(x=>x.kind==='hold'),{kind:'hold',refs:[[6],[6,7]],issue:'repeated'});
  assert.deepEqual(r.items.find(x=>x.kind==='down').refs,[[2],[3]]);
  assert.deepEqual(r.items.find(x=>x.kind==='up').refs,[[3],[4]]);
  const report=p.report(r,true);
  assert.match(report,/^EXAMPLE/);
  assert.match(report,/New list · 6 data rows .*SKU column 2 · Price column 1/);
  assert.match(report,/Review \| 6 \| 6, 7 \| SKU used/);
});
test('every digit boundary and direction agree with integer cents',()=>{
  const choices=[1n,9n,10n,99n,100n,101n,500n,999n,1000n,1200n,2501n,
    9999n,10000n,10001n,100000n,900719925474099201n,900719925474099202n,10n**36n];
  const asMoney=n=>(n/100n)+'.'+String(n%100n).padStart(2,'0');
  for (const a of choices) for (const b of choices)
    assert.equal(price(asMoney(a),asMoney(b)).kind,a===b?'same':a<b?'up':'down',a+' to '+b);
});
test('decimal comma, optional symbol and zero padding compare without rounding',()=>{
  for (const [a,b] of [['005,0','5.00'],['$ 1,100.20','1100,2'],['003.5','3.50'],['£1.00','£1']])
    assert.equal(price(a,b).kind,'same');
  for (const n of ['','1,200','0','£0.00','€ 0,0','-5','2.001','USD 2','NaN','3e4','=1+2','+2','2,3,4','12/12']) {
    assert.equal(price('5',n).kind,'hold',n);
    assert.equal(price(n,'5').kind,'hold',n);
  }
});
test('conflicting explicit currency symbols anywhere in the selected columns stop the comparison',()=>{
  for (const [a,b] of [['A,$5','A,€5'],['A,5\nB,£5','A,€5'],['A,€1\nA,$1','A,1']]) {
    assert.throws(()=>compare(a,b),/currency/);
    assert.throws(()=>compare(b,a),/currency/);
  }
  assert.equal(p.compare(list('SKU,Price,Cost\nA,$3,£4'),data('A,$5')).counts.up,1);
});
test('only one exact SKU on each side can determine direction',()=>{
  for (const other of ['A,','A,10','A,13',' A,10','a,10','Ａ,10','A\u200b,10','A\u202d,10']) {
    const rows='A,10\n'+other;
    for (const r of [compare(rows,'A,12'),compare('A,12',rows)]) {
      assert.equal(r.items.length,1,other);
      assert.equal(r.items[0].kind,'hold',other);
      assert.equal(r.items[0].refs.flat().length,3);
    }
  }
});
test('no blank, exponent, interpolated or ambiguous matches, even if both prices agree',()=>{
  for (const [a,b] of [['00107','107'],['a','A'],[' Ａ','A'],['A','A\u200d'],['A ','A '],['1E8','1E8'],
    ['1.23E+14','1.23E+14'],['=9','=9'],['\u200bA','\u200bA'],['＠X','＠X'],['','']]) {
    const r=compare(a+',10',b+',10');
    assert.equal(r.counts.hold,r.items.length);
    assert.equal(r.items.flatMap(x=>x.refs.flat()).length,2);
  }
  assert.equal(compare(',2\n,3',',2').counts.hold,3);
  for (const code of ['00107','__proto__','constructor','a-z','124b','toString'])
    assert.equal(compare(code+',1',code+',2').counts.up,1);
});
test('source record numbers survive blanks, quoted newlines and reordered columns',()=>{
  const a=list('SKU,Price,Note\nA,10,"one\ntwo"\n\nB,12,');
  const b=list('Price;SKU\n13;B\n10;A');
  const r=p.compare(a,b);
  assert.deepEqual(r.items,[{kind:'same',refs:[[2],[3]],issue:''},{kind:'up',refs:[[4],[2]],issue:''}]);
  assert.deepEqual(r.inputs[0],{rows:2,empty:1,sku:1,price:2});
  assert.deepEqual(r.inputs[1],{rows:2,empty:0,sku:2,price:1});
});
test('a price chosen separately on each side has to be a real distinct column',()=>{
  const a=list('SKU,Regular price,Sale price\nT,19,14'), b=data('T,16');
  assert.equal(a.price,null);
  for(const bad of [{price:null},{price:-1},{price:0},{price:3},{price:'1'},{sku:-1},{sku:0.7},{sku:NaN}]) {
    assert.throws(()=>p.compare({...a,...bad},b),/earlier/);
    assert.throws(()=>p.compare(b,{...a,...bad}),/new list/);
  }
  assert.equal(p.compare({...a,price:1},b).counts.down,1);
  assert.equal(p.compare({...a,price:2},b).counts.up,1);
  assert.equal(p.compare({...a,price:1},b).inputs[0].price,2);
});
test('reports and comparison data contain no source headings, codes, values or filenames',()=>{
  const pair=['9843.77','1759.23'].map(n=>({
    table:csv.parse('SECRET_CODE,HIDDEN_COST,PRIVATE_NAME\nsecret_product,'+n+',=SENSITIVE\n@SECRET_A,1234.56,private_name','SECRET_DATA.csv'),
    sku:0,price:1}));
  const r=p.compare(...pair);
  assert.equal(r.counts.down,1);
  assert.equal(r.counts.hold,1);
  for (const text of [p.report(r),p.report(r,true),JSON.stringify(r)])
    assert.doesNotMatch(text,/secret|private_name|hidden_cost|sensitive|9843|1759|1234/i);
});
test('the report covers 10,000 reversed matches once and never calculates a Cartesian product',()=>{
  const rows=Array.from({length:10000},(_,i)=>'S'+i+','+(i+1));
  const r=compare(rows.join('\n'),rows.slice().reverse().join('\n'));
  assert.equal(r.counts.same,10000);
  assert.deepEqual(r.items[0].refs,[[2],[10001]]);
  assert.deepEqual(r.items.at(-1).refs,[[10001],[2]]);
  assert.equal(p.report(r).match(/^Same price \|/gm).length,10000);
  const repeats=Array(10000).fill('B,13').join('\n');
  const held=compare(repeats,repeats);
  assert.equal(held.items.length,1);
  assert.equal(held.items[0].kind,'hold');
  assert.equal(held.items[0].refs.flat().length,20000);
  assert.equal((p.report(held).match(/10001/g)||[]).length,2);
  assert.throws(()=>data(repeats+'\nA,2'),/10,000/);
});
test('each real record belongs to exactly one decision, swapping files reverses price changes',()=>{
  const a='A,2\nB,3\nA,2\nB,4\nD,5\nX,5\n,13\nZ,14\nM,4\nS,3';
  const b='Z,15\nD,9\nM,3\nY,6\nY,7\nb,7\nX,5\nB,5\n,13\nT,12\nV,9';
  const r=compare(a,b),back=compare(b,a);
  assert.equal(sum(r.counts),r.items.length);
  for(const [l,h] of [['up','down'],['down','up'],['absent','added'],['added','absent'],['hold','hold'],['same','same']])
    assert.equal(r.counts[l],back.counts[h]);
  for(const side of [0,1])assert.deepEqual(r.items.flatMap(i=>i.refs[side]).sort((a,b)=>a-b),
    Array.from({length:r.inputs[side].rows},(_,i)=>i+2));
});
test('the comparison is local and the live checker has a first-party discoverable path',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const html=read('express/catalog-checker/compare/index.html');
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes("form-action 'none'"));
  assert.doesNotMatch(html,/<form\b|<iframe\b|<script[^>]+src="https?:/i);
  assert.doesNotMatch(read('assets/price-lists.js')+read('assets/price-compare.js')+read('assets/catalog-separator.js'),
    /innerHTML|sessionStorage|localStorage|indexedDB|navigator\.|fetch\(|XMLHttpRequest|document\.cookie|buy\.stripe\.com/i);
  const note=read('assets/supplier-question.js');
  const copy='navigator.clipboard.writeText(note.textContent)';
  assert.ok(note.includes(copy));
  assert.doesNotMatch(note.replace(copy,''),
    /innerHTML|sessionStorage|localStorage|indexedDB|navigator\.|fetch\(|XMLHttpRequest|document\.cookie|buy\.stripe\.com|\.files\b|\.value\b|PriceCompare|CatalogCheck/i);
  assert.deepEqual([...note.matchAll(/getElementById\('([^']+)'\)/g)].map(m=>m[1]),
    ['copy-question','question-body','question-status']);
  const checker=read('express/catalog-checker/index.html');
  const destination='href="/express/catalog-checker/compare/"';
  const result=checker.slice(checker.indexOf('id="detail"'),checker.indexOf('id="findings"'));
  assert.ok(result.includes(destination+' target="_blank" rel="noopener noreferrer"'));
  for(const page of ['express/index.html','express/data-cleanup/index.html','guides/duplicate-sku-prices/index.html']){
    const source=read(page);
    assert.ok(source.includes(destination),page);
    assert.match(source,/href="\/express\/catalog-checker\/(?:#example)?"/,page);
  }
  assert.ok(read('sitemap.xml').includes('<loc>https://okiedoke.design/express/catalog-checker/compare/</loc>'));
  assert.ok(read('express/data-cleanup/index.html').includes('id="data-premium"'));
});
