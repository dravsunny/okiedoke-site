// Run with node --test tools/catalog.test.cjs. Synthetic inputs only.
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const e=require('../assets/catalog-engine.js');
const check=(text,sku=0,price=1)=>e.inspect(e.parse(text),sku,price);
const flags=result=>Object.fromEntries(result.results.map(x=>[x.code,x.refs]));
test('mixed heading punctuation uses all records before settling on a separator',()=>{
  for(const [text,heading] of [
    ['SKU\tPrice, EUR\r\n00107\t12,99\r\nABC\t13.00\r\n','Price, EUR'],
    ['SKU,Price; EUR\n00107,12.99','Price; EUR'],
    ['SKU;"Price, EUR"\n00107;12,99','Price, EUR'],
    ['SKU\t"Item, vendor; ""size"""\n00107\tM','Item, vendor; "size"']
  ]){
    const t=e.parse(text);
    assert.deepEqual(t.header,['SKU',heading]);
    assert.equal(t.rows[0].cells[0],'00107');
  }
  assert.equal(e.parse('SKU\nZ12\n0001').header.length,1);
});
test('multiple valid separators require a choice, even when counts differ',()=>{
  for(const text of ['SKU;Price, EUR\n00107;12,99','SKU;Price, EUR, each\n00107;12,99,low']){
    assert.throws(()=>e.parse(text,'shop.csv'),err=>{
      assert.deepEqual(err.separators,[',',';']);
      assert.doesNotMatch(err.message,/shop|00107|EUR|12,99/);
      return true;
    });
    assert.equal(e.parse(text,'shop.csv',';').rows[0].cells[0],'00107');
    assert.throws(()=>e.parse(text,'shop.csv','|'),/separator/i);
  }
  assert.throws(()=>e.parse('SKU\tPrice, EUR\n00107\t12,99'),e=>e.separators?.includes('\t'));
  assert.throws(()=>e.parse('SKU;Price, EUR\nA;12,0,0;1'),/separator|fields/);
});
test('choosing a separator preserves record limits, quoting and paid file checks',()=>{
  const text='SKU;Price, EUR\r\n\r\n=X;12,99\r\n';
  const t=e.parse(text,'stock.csv',';');
  assert.deepEqual(t.rows,[{n:3,cells:['=X','12,99']}]);
  assert.ok(t.orderNote);
  assert.throws(()=>e.parse('SKU;Price, EUR\n"open;12,99','',';'),/quote/);
  assert.throws(()=>e.parse('SKU;Price, EUR\n'+'Q;12,99\n'.repeat(10001),'',';'),/10,000/);
  assert.throws(()=>e.parse('SKU;Price, EUR\n'+'A'.repeat(e.limit),'',';'),/5 MiB/);
});
test('a malformed list cannot silently switch from three columns to the decimal comma',()=>{
  const text='SKU;Product;Price, EUR\n00107;Ink mug;12,99\n00255;Blue;Pencil;8,49';
  assert.throws(()=>e.parse(text),error=>{
    assert.match(error.message,/disagree/);
    assert.deepEqual(error.separators,[',',';']);
    return true;
  });
  assert.throws(()=>e.parse(text,'',';'),/Record 3 has 4 fields/);
});
test('store decisions alone never recommend purchasing a cleanup',()=>{
  for (const csv of ['A,18\nA,16','A,','A,?','A,0',',1','a,1\nA,2','A,1,red\nA,1,blue','1e8,2']) {
    const r=check((csv.includes('red')?'SKU,Price,Color\n':'SKU,Price\n')+csv);
    assert.equal(e.route(r),'source',csv);
    assert.equal(e.question(r,null,0),'');
  }
  const clear=check('SKU,Price\nA,18\nB,16');
  assert.equal(e.route(clear),'clear');
  assert.equal(e.question(clear,null,0),'');
  assert.equal(e.route(clear,3),'premium');
  assert.equal(e.route(check('SKU,Price\n A,18')),'standard');
});
test('one file, requested merges and unsupported totals route independently',()=>{
  const late=check('SKU,Price\n'+Array.from({length:9998},(_,i)=>'SKU'+i+',').join('\n')+'\nlast,2\nlast,2');
  assert.equal(e.route(late),'premium');
  assert.deepEqual(flags(late).duplicate,[10000,10001]);
  const repeat=check('SKU,Price\nA,2\nA,2');
  for (const [size,tier] of [[2,'standard'],[3000,'standard'],[3001,'premium'],[10000,'premium']]) {
    assert.equal(e.route({...repeat,total:size}),tier);
  }
  for (const n of [NaN,0,1,2,-1,2.5,Infinity,Number.MAX_SAFE_INTEGER+1]) {
    assert.equal(e.route(repeat,n),'invalid');
    assert.equal(e.question(repeat,n,1),'');
  }
  for (const n of [3,3000,10000]) assert.equal(e.route(repeat,n),'premium');
  assert.equal(e.route(repeat,10001),'larger');
  assert.match(e.question(repeat,10001,3),/more than 10,000/);
  assert.doesNotMatch(e.question(repeat,10001,3),/Standard|Premium|data-premium/);
});
test('format questions work for a single cell, a repeat or a clear check without sending product data',()=>{
  for(const rows of ['private_sku,-13.77','private_sku,-13.77\nprivate_sku,-13.77','private_sku,13.77']) {
    const raw='private_header,private_price,private_note\n'+rows.split('\n').map(l=>l+',+private_value').join('\n');
    for(const col of [1,-1]){
      const r=e.inspect(e.parse(raw,'private_file.csv'),0,col);
      for(const [n,label] of [[null,'up to 3,000'],[3000,'up to 3,000'],[3001,'3,001 to 10,000'],[10000,'3,001 to 10,000'],[10001,'more than 10,000'],[987654321,'more than 10,000']]){
        const note=e.formatQuestion(r,n,2);
        assert.ok(note.includes(label));
        assert.match(note,/monthly/);
        assert.doesNotMatch(note,/private|13\.77|987654321|Standard|Premium|https?:|Express order|\.csv/i);
        assert.equal(e.question(r,n,2),'');
        assert.equal(e.brief(r,n),'');
      }
      for(const total of [NaN,0,r.total,3.1])assert.equal(e.formatQuestion(r,total,1),'');
      for(const cadence of [-1,'1',1.1,4])assert.equal(e.formatQuestion(r,null,cadence),'');
    }
  }
  const ordinary=check('sku,price\nprivate,2\nprivate,2');
  assert.equal(e.formatQuestion(ordinary,null,0),'');
  for(const file of ['private..csv','private.tsv']){
    const t=e.parse('sku,price\nprivate,2\nprivate,2',file);
    assert.equal(e.formatQuestion(e.inspect(t,0,1),null,0),'');
  }
});
test('opt-in batch questions expose counts and fixed choices only',()=>{
  const raw='private_role,private_price\nprivate_product,3999\nprivate_product,3999';
  const r=check(raw);
  for (const [frequency,phrase] of [[0,'one-time'],[1,'weekly'],[2,'monthly'],[3,'as needed']]) {
    const one=e.question(r,null,frequency), many=e.question(r,3200,frequency);
    for (const note of [one,many]) {
      assert.equal(note.includes(phrase),true);
      assert.match(note,/flagged 2 of 2/);
      assert.doesNotMatch(note,/private|3999|=private|Records 2|Express order/);
    }
    assert.match(one,/Standard.*\r\n[\s\S]+#data-standard$/);
    assert.match(many,/Premium.*\r\n.*3,200[\s\S]+#data-premium$/);
  }
  assert.equal(e.question(r,null,'private'),'');
  assert.equal(e.question(r,null,4),'');
  assert.doesNotMatch(e.question(r,1234567891,2),/1234567891|1,234,567,891/);
});
test('free checks remain useful when an attachment does not fit a paid order',()=>{
  const raw='SKU,Price\nsecret-item,3999\nsecret-item,3999';
  for (const filename of ['private.TSV','private.txt','private&name.csv','private..csv','_private.csv','COM1.csv','Fresh stock (2).CSV','Crème-2026.csv','a'.repeat(117)+'.csv']) {
    const file=e.parse(filename.endsWith('.csv')?raw:raw.replaceAll(',','\t'),filename);
    const r=e.inspect(file,0,1);
    assert.deepEqual(flags(r),{duplicate:[2,3]});
    assert.equal(e.route(r),'review');
    assert.equal(e.route(r,2),'invalid');
    assert.equal(e.route(r,5000),'review');
    assert.equal(e.route(r,10001),'larger');
    assert.match(e.report(r),/Records 2, 3/);
    assert.match(e.report(r),/Before ordering/);
    assert.doesNotMatch(e.report(r),/private|secret-item|3999|COM1/);
    for (const n of [null,3,10001]) {
      assert.equal(e.question(r,n,2),'');
      assert.equal(e.brief(r,n),'');
    }
  }
  for (const filename of ['','Fresh stock 2.CSV','Creme-2026.csv','stock_2026.12.cSv','a'.repeat(116)+'.csv']) {
    const r=e.inspect(e.parse(raw,filename),0,1);
    assert.equal(e.route(r),'standard');
    assert.equal(e.route(r,40),'premium');
    assert.doesNotMatch(e.report(r),/Before ordering/);
  }
});
test('check compatibility across columns, headers and quoted fields even with price checks off',()=>{
  for (const value of [' -5','+0042','\uFEFF@private','=private','＠private','＋private','－private','＝private','bad\u0080cell']) {
    const table=e.parse('SKU,Price,Note\n00107,5,"'+value+'"\n00107,5,"'+value+'"','private.csv');
    for (const price of [1,-1]) {
      const r=e.inspect(table,0,price);
      assert.equal(e.route(r),'review');
      assert.equal(e.question(r,4,1),'');
      assert.equal(e.brief(r,null),'');
      assert.doesNotMatch(e.report(r),/private|00107/);
    }
  }
  assert.equal(e.route(check('SKU,+Price\nA,5\nA,5')),'review');
  assert.equal(e.route(check('SKU,Price\nBK-40,7\nBK-40,7')),'standard');
  assert.equal(e.route(check('SKU,Price\nA,-2')),'source');
  assert.equal(e.route(check('SKU,Price\nA,-2'),9),'review');
});
test('attachment field limits count characters, not UTF-16 code units',()=>{
  const raw='SKU,Price,Notes\n A,5,';
  // The two alternate delimiters each see the entire record as one field.
  const room=1048576-' A,5,'.length;
  assert.equal(e.route(check(raw+'x'.repeat(room)+'📦')),'review');
  assert.equal(e.route(check(raw+'x'.repeat(room-1)+'📦')),'standard');
});
test('other delimiter readings can require a format check without changing the free results',()=>{
  for (const row of ['x,12;-4','x,blue\t+1','x,"ABC; -2"','x,12\t@memo']) {
    const r=check('SKU,Price\n'+row+'\n'+row);
    assert.deepEqual(flags(r).duplicate,[2,3]);
    assert.equal(e.route(r),'review');
  }
  assert.equal(e.route(check('"SKU";"Price"\nA;5\nA;5')),'review');
  assert.equal(e.route(check('SKU,Price\n"A, -40",5\n"A, -40",5')),'standard');
  assert.equal(e.route(check('SKU,Price\n"BK-40 ""red""",5\n"BK-40 ""red""",5')),'standard');
});
test('eight-row fixture counts rows, not total flags',()=>{
  const r=check(e.sample,0,3);
  assert.deepEqual([r.total,r.count],[8,5]);
  assert.deepEqual(flags(r),{duplicate:[5,6],conflict:[2,3],missing:[7]});
  const sampleFile=fs.readFileSync(path.resolve(__dirname,'../express/catalog-checker/stock-clean.csv'),'utf8');
  const clean=e.parse(sampleFile).rows,raw=e.parse(e.sample).rows;
  assert.equal(clean.length,7);
  assert.deepEqual(clean.map(x=>x.cells.slice(0,4)),raw.filter(x=>x.n!==6).map(x=>x.cells));
  assert.equal(clean.filter(x=>x.cells[4]).length,3);
});
test('header aliases, uncertain assignments, same-column refusal',()=>{
  assert.deepEqual(e.columns(['Title','Variant SKU ','Variant Price']),{sku:1,price:2});
  assert.deepEqual(e.columns(['Price','Price','SKU','Item code']),{sku:-1,price:null});
  assert.throws(()=>check(e.sample,0,0),/different/);
  assert.throws(()=>check(e.sample,-1),/choose/i);
  assert.throws(()=>check(e.sample,0,4),/different/);
});
test('regular prices and a deliberate skip are different from an unresolved choice',()=>{
  for (const column of ['Regular price','REGULAR_PRICE',' regular-price ']) {
    assert.deepEqual(e.columns([column,'SKU']),{sku:1,price:0});
  }
  assert.deepEqual(e.columns(['SKU','Color']),{sku:0,price:-1});
  assert.deepEqual(e.columns(['SKU','Price']),{sku:0,price:1});
  assert.deepEqual(e.columns(['SKU','Sale price']),{sku:0,price:1});
  assert.deepEqual(e.columns(['SKU','Price','Unit price']),{sku:0,price:null});
  assert.deepEqual(flags(check('SKU,Regular price\n00107,18\n00107,16')),{conflict:[2,3]});
});
test('blank optional sale prices do not hide a regular-price conflict in either column order',()=>{
  for (const regular of [0,2]) {
    const line=(sku,price)=>regular===0?[price,sku,'']:[ '',sku,price];
    const header=regular===0?['Regular price','SKU','Sale price']:['Sale price','SKU','Regular price'];
    const rows=Array.from({length:98},(_,i)=>line('unique'+i,10));
    const t=e.parse([header,...rows,line('00107',18),line('00107',16)].map(r=>r.join(',')).join('\n'));
    const choice=e.columns(t.header);
    assert.deepEqual(choice,{sku:1,price:null});
    assert.throws(()=>e.inspect(t,choice.sku,choice.price),/Several price columns/);
    const selected=e.inspect(t,choice.sku,regular);
    assert.deepEqual([selected.count,selected.total],[2,100]);
    assert.deepEqual(flags(selected),{conflict:[100,101]});
    assert.equal(e.route(selected),'source');
    assert.equal(e.inspect(t,choice.sku,2-regular).count,100);
    const skipped=e.inspect(t,choice.sku,-1);
    assert.equal(skipped.checksPrice,false);
    assert.deepEqual(flags(skipped),{shared:[100,101]});
  }
});
test('the private downloads distinguish identical flags on two price columns without copying headers',()=>{
  const t=e.parse('Private price A,Supplier code,Private price B\n781.55,WB-021,541.99\n802.77,WB-021,645.88\n313.57,PK-680,172.77\n313.57,PK-680,172.77','winter-warehouse.csv');
  const first=e.inspect(t,1,0), last=e.inspect(t,1,2);
  assert.deepEqual(flags(first),{duplicate:[4,5],conflict:[2,3]});
  assert.deepEqual(flags(last),flags(first));
  for(const render of [e.report,r=>e.brief(r,null),r=>e.brief(r,22)]){
    assert.match(render(first),/column 2 for SKUs and column 1 for prices/);
    assert.match(render(last),/column 2 for SKUs and column 3 for prices/);
    for(const result of [first,last]){
      assert.match(render(result),/file or pasted table you checked/);
      assert.doesNotMatch(render(result),/private price|supplier code|WB-021|PK-680|winter-warehouse|781\.55|645\.88/i);
    }
  }
  assert.equal(e.route(first),'standard');
  assert.equal(e.route(last),'standard');
  assert.equal(e.question(first,null,2),e.question(last,null,2));
  assert.doesNotMatch(e.question(first,null,2),/column|supplier code|private price|WB-021|781\.55/i);
});
test('skipping prices leaves the SKU position visible even at the last supported column',()=>{
  const csv='Price,'.repeat(249)+'SKU\n'+'9,'.repeat(249)+'001A\n'+'9,'.repeat(249)+'001A';
  const skipped=check(csv,249,-1);
  assert.equal(skipped.priceColumn,null);
  for(const text of [e.report(skipped),e.brief(skipped,null)]){
    assert.match(text,/column 250 for SKUs\. Price checks were skipped\./);
    assert.equal(text.match(/Price checks were skipped/g).length,1);
    assert.doesNotMatch(text,/column 0 |for prices|001A|undefined|null/);
  }
});
test('quotes, BOM, embedded CRLF, escaped punctuation and empty lines',()=>{
  const t=e.parse('\ufeffSKU,Name,Price\r\n"0003","One, ""two""\r\nthree",12\r\n\r\n0004,next,14\n');
  assert.deepEqual(t.rows,[{n:2,cells:['0003','One, "two"\r\nthree','12']},{n:4,cells:['0004','next','14']}]);
  assert.equal(t.empty,1);
  assert.deepEqual(e.parse('"Item, vendor";SKU;price\rA;002;9,60').rows[0].cells,['A','002','9,60']);
  assert.equal(check('SKU\tprice\r\n12\t12.5\r\n11\t0,50').count,0);
});
test('identifier matching retains zeros, distinguishes case and flags exponential notation',()=>{
  const r=check('SKU,Price\n003,1\n3,1\nx,1\nX,1\n x ,1\n,1\n1.23E+14,2\n__proto__,1');
  assert.deepEqual(flags(r),{blank:[7],spaces:[6],lookalike:[2,3,4,5,6],exponent:[8],shared:[4,6]});
  assert.equal(r.count,7);
});
test('separate variants and prices from true identical records',()=>{
  let r=check('sku;price;color\nx;5.00;a\nx;5,0;b\nx;005;c\nx;005;c\nx;;d');
  assert.deepEqual(flags(r),{duplicate:[4,5],shared:[2,3,4,5,6],missing:[6]});
  assert.equal(r.count,5);
  r=check('sku,price\nx,1\nx,2\nx,1');
  assert.deepEqual(flags(r),{duplicate:[2,4],conflict:[2,3,4]});
  assert.equal(r.count,3);
});
test('separate interleaved matches and do not disclose any source values',()=>{
  const r=check('SKU,Price\n=private_A,18\nprivate_B,6\nprivate_B,7\n=private_A,16\nprivate_C,2\nprivate_D,4\nprivate_D,4\nprivate_C,2');
  assert.deepEqual(flags(r),{duplicate:[6,7,8,9],conflict:[2,3,4,5]});
  assert.deepEqual(r.results.map(x=>x.groups),[[[6,9],[7,8]],[[2,5],[3,4]]]);
  assert.equal(r.count,8);
  const report=e.report(r);
  assert.match(report,/Set 1: Records 2, 5\r\nSet 2: Records 3, 4/);
  assert.match(report,/Set 1: Records 6, 9\r\nSet 2: Records 7, 8/);
  assert.doesNotMatch(report,/private_|18|16|Records 2, 3, 4, 5/);
  assert.doesNotMatch(e.brief(r,null),/private_|18|16/);
});
test('same code can have two distinct exact repeats and one price conflict',()=>{
  const csv='sku,price,name\n01,1,"a\nb"\n01,2,c\n\n01,2,c\n01,1,"a\nb"\n01,,d\n01,1,"a\nb"\n1,3,e\n1,4,f\n1,bad,g';
  const r=check(csv);
  const groups=code=>r.results.find(x=>x.code===code).groups;
  assert.deepEqual(groups('duplicate'),[[2,6,8],[3,5]]);
  assert.deepEqual(groups('conflict'),[[2,3,5,6,8],[9,10]]);
  assert.deepEqual(flags(r).missing,[7]);
  assert.deepEqual(flags(r).price,[11]);
  const skipped=check(csv,0,-1);
  assert.deepEqual(skipped.results.find(x=>x.code==='duplicate').groups,groups('duplicate'));
  assert.ok(!flags(skipped).conflict);
  assert.doesNotMatch(e.report(check(e.sample,0,3)),/Set \d+:/);
});
test('all 5000 pairs are in the full report, ordered by first matching record',()=>{
  const rows=Array.from({length:5000},(_,i)=>'id'+i+',1');
  const r=check('SKU,Price\n'+rows.concat(rows.slice().reverse()).join('\n'));
  const groups=r.results[0].groups;
  assert.equal(groups.length,5000);
  assert.deepEqual(groups[0],[2,10001]);
  assert.deepEqual(groups.at(-1),[5001,5002]);
  const output=e.report(r);
  assert.equal(output.match(/Set \d+:/g).length,5000);
  assert.match(output,/Set 5000: Records 5001, 5002/);
  assert.doesNotMatch(output,/id\d+/);
});
test('do not silently coerce missing prices, currency or separators',()=>{
  const r=check('sku;price\nx;0\ny;00.00\nz;-4\na;5,000.00\nb;£6\nc;\nd;0,05\ne;1.234\nf;+5');
  assert.deepEqual(flags(r),{missing:[7],price:[4,9,10],zero:[2,3]});
  assert.equal(check('SKU\nZ12\n0001',0,-1).count,0);
});
test('save contains no raw headers, codes, prices or formula text',()=>{
  const r=check('MyPrivateSKU,Price\n=privateCode,3999\n=privateCode,3\n@neverinclude,-2');
  for(const t of [e.report(r),e.brief(r,null),e.brief(r,3002)]) assert.doesNotMatch(t,/private|neverinclude|3999/i);
  assert.equal(e.brief(r,3002),'');
  assert.match(e.brief(check('sku,price\nA,2\nA,2'),3002),/3002/);
  assert.match(e.report(r),/Records 2, 3/);
});
test('reject malformed input, binary data and oversize tables without partial analysis',()=>{
  for(const bad of ['','\nSKU\na','SKU,Title','sku,pr\n"123,0','a,b\n3,4,5','a,b\n1','x\na"','x\n"q"x','x\nz\0','x'.repeat(e.limit+1),'x\n'+'â'.repeat(e.limit/2),'a,'.repeat(250)+'b\n1','SKU\n'+'x\n'.repeat(10001)])assert.throws(()=>e.parse(bad));
  const r=check('SKU,Price\n'+'A,1\n'.repeat(10000));
  assert.equal(r.count,10000);
  assert.equal(r.results[0].refs[9999],10001);
});
test('deterministic round trips for supplier commas, quotes, tabs and line breaks',()=>{
  const pieces=['A','"','\t',';',',','£','\n','\r\n','Я','001',' ', '🎨'];
  let n=24691;
  const next=()=>n=(n*48271)%2147483647;
  for (const sep of [',',';','\t']) {
    const rows=Array.from({length:800},()=>Array.from({length:6},()=>Array.from({length:next()%12},()=>pieces[next()%pieces.length]).join('')));
    const body=rows.map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(sep)).join('\r\n');
    const raw=['sku','price','opt1','opt2','title','text'].join(sep)+'\r\n'+body;
    assert.deepEqual(e.parse(raw).rows.map(r=>r.cells),rows);
  }
});
test('skip whitespace and empty spreadsheet records without counting a higher price band',()=>{
  const r=check('sku,price\nA,4\n'+',\n'.repeat(4000)+'  ,  \na,3\n\u200bA,2');
  assert.deepEqual([r.total,r.empty],[3,4001]);
  assert.deepEqual(flags(r),{lookalike:[2,4004,4005]});
});
test('a single currency can be compared without conversion, uncertain values remain visible',()=>{
  const r=check('sku;price\n001;$1,112.45\n001;$1112.40\n002;$1,000\n003;');
  assert.deepEqual(flags(r),{conflict:[2,3],price:[4],missing:[5]});
  assert.match(e.report(r),/excluded from comparison: 2/);
  assert.throws(()=>check('sku;price\nA;€8\nA;$9'),/currency/);
  assert.equal(check('sku;price\nA;€8\nA;$9',0,-1).count,2);
});
