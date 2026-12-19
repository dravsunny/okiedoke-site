// Only fixed messages, counts and record positions go into a comparison or export.
// The input tables stay with the page, separate from this printable result.
(() => {
  'use strict';
  const csv=typeof module!=='undefined' && module.exports ? require('./catalog-engine.js') : window.CatalogCheck;
  if (!csv?.skuHint || !csv.amount) return;

  const example=[
    'SKU,Price,Product\n00107,18.00,Mug\nBK-40,14.00,Book\nPN-05,3.50,Pencil\nLS-80,9.00,Laces\nTL-20,11.00,Towel',
    'Price,SKU,Product\n3.50,PN-05,Pencil\n16.00,00107,Mug\n17.00,BK-40,Book\n22.00,AC-41,Pouch\n11.00,TL-20,Towel\n12.00,TL-20,Towel'
  ];
  const names={
    up:'Price rose',down:'Price fell',same:'Same price',
    added:'New list only',absent:'Earlier list only',hold:'Review'
  };
  const reasons={
    missing:'Missing SKU',
    unclear:'Check SKU formatting',
    similar:'Similar SKU spellings',
    repeated:'SKU used more than once in a list',
    zero:'Confirm a zero price',
    price:'Check a missing or unclear price'
  };
  // Even an unpriced record can make another record a duplicate. Build the
  // index across both complete tables before deciding which matches are safe.
  function compare(earlier,newer) {
    const groups=new Map(),symbols=new Set();
    const inputs=[earlier,newer].map(({table,sku,price},side)=>{
      const which=side?'new':'earlier';
      const valid=n=>Number.isInteger(n)&&n>=0&&n<table.header.length;
      if (!valid(sku)||!valid(price)||sku===price) throw Error('Choose separate SKU and price columns for the '+which+' list.');
      for (const {n,cells} of table.rows) {
        const code=cells[sku],raw=cells[price],clean=code.trim();
        const symbol=raw.trim().match(/^[$€£]/);
        if (symbol) symbols.add(symbol[0]);
        // Each empty identifier is a separate record, even across two lists.
        const key=csv.skuHint(clean.replace(/[\p{Cc}\p{Cf}]/gu,'').trim())||Symbol();
        if (!groups.has(key))groups.set(key,{refs:[[],[]],code,reason:'',prices:[]});
        const group=groups.get(key);
        group.refs[side].push(n);
        if (!clean) group.reason='missing';
        else if (code!==group.code) group.reason='similar';
        else if (clean!==code || /[\p{Cc}\p{Cf}]/u.test(code) || /^[=+@-]/.test(code.normalize('NFKC')) ||
            /^\d+(?:[.,]\d+)?e[+-]?\d+$/i.test(clean.normalize('NFKC'))) group.reason='unclear';
        else if (group.refs[side].length>1)group.reason ||= 'repeated';
        group.prices[side]=csv.amount(raw);
      }
      return {rows:table.rows.length,empty:table.empty,sku:sku+1,price:price+1};
    });
    if (symbols.size>1) throw Error('The two lists contain different currency symbols. Compare one currency at a time.');
    const counts={up:0,down:0,same:0,added:0,absent:0,hold:0},items=[];
    for (const {refs,prices,reason} of groups.values()) {
      let issue=reason;
      if (prices.includes('price')||prices.includes('missing')) issue ||= 'price';
      if (prices.includes('0.00')) issue ||= 'zero';
      let kind='hold';
      if (!issue) {
        if (!refs[0].length) kind='added';
        else if (!refs[1].length) kind='absent';
        else {
          // Canonical positive decimals have two fractional digits. Compare
          // by length then lexically, without converting prices to floats.
          const [a,b]=prices;
          if (a===b) kind='same';
          else kind=(b.length===a.length ? b>a : b.length>a.length) ? 'up' : 'down';
        }
      }
      counts[kind]++;
      items.push({kind,refs,issue});
    }
    return {inputs,counts,items};
  }
  function report({inputs,counts,items},demo=false) {
    const details=inputs.map((x,i)=>(i?'New':'Earlier')+' list · '+x.rows+' data rows · '+x.empty+
      ' empty records skipped · SKU column '+x.sku+' · Price column '+x.price);
    return [
      (demo?'EXAMPLE · ':'')+'Okiedoke · Supplier price comparison',
      ...details,
      'Read each list separately. Count columns from 1 on the left. The header is record 1.',
      'Empty records count in the numbering. A quoted line break stays in one record.',
      'Only unique exact codes with clear positive prices are compared. Check that currency, unit, variant and price type agree.',
      'A code in one list alone does not prove a product was added or discontinued.',
      'Resolve each review group before matching. Recheck after corrections. No file or store was changed.',
      '',
      'Groups · '+Object.keys(names).map(key=>names[key]+' '+counts[key]).join(' · '),
      'Result | Earlier records | New records | Review first',
      ...items.map(({kind,refs,issue})=>[names[kind],refs[0].join(', ')||'—',refs[1].join(', ')||'—',reasons[issue]||''].join(' | '))
    ].join('\r\n');
  }
  // Paid intake compares attachments by filename, even across different folders.
  // Keep names out of the comparison, exported notes and all URLs.
  function mergePlan(files) {
    const total=files[0].rows+files[1].rows;
    const [a,b]=files.map(f=>f.filename.normalize('NFC').toLowerCase());
    const notes=[];
    if(total>10000)notes.push('These lists exceed the 10,000-row limit. Ask about the size before paying. Leave out files and product details.');
    if(a && a===b)notes.push('Save copies with different names, such as earlier.csv and newer.csv. Changing only the capitalization won’t work. Replace a list above and compare again.');
    files.forEach((f,i)=>{
      if(f.orderNote)notes.push((i?'New list':'Earlier list')+' · '+f.orderNote);
    });
    return {ready:!notes.length,notes};
  }
  function mergeBrief({inputs,counts}) {
    return [
      'Okiedoke Express | Two-file merge worksheet',
      'Fill this in locally. Downloading does not create an order.',
      'After checkout, reply to the order email from the address you paid with. Keep the subject.',
      'Use different names for the files. Aim for 14 MB or less in total. Leave out sensitive information and account access.',
      '',
      'Both lists together · '+(inputs[0].rows+inputs[1].rows)+' data rows',
      ...inputs.map((x,i)=>(i?'New':'Earlier')+' list · '+x.rows+(x.rows===1?' row':' rows')+' · SKU column '+x.sku+' · price column '+x.price),
      'Count columns from 1 on the left. The header is record 1.',
      'If you pasted a selection, these counts and positions describe only that selection. Check both complete files before paying.',
      'Exact price changes · '+(counts.up+counts.down)+'   |   Groups to review · '+counts.hold,
      'Only in the earlier list · '+counts.absent+'   |   Only in the new list · '+counts.added,
      '',
      'Which file is earlier and which is new? ____',
      'What makes two rows the same item, including size or pack? ____',
      'Which fields must stay as text, including codes with leading zeros? ____',
      'Currency, unit, price type and effective date ____',
      'Which values should be used for confirmed matches? ____',
      'How should items in only one file be handled? ____',
      'Flag conflicting prices and repeated codes. Keep the original values unless I confirm changes.',
      'Output format and what to summarize ____'
    ].join('\r\n');
  }
  const api=Object.freeze({example,names,reasons,compare,report,mergePlan,mergeBrief});
  if (typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.PriceCompare=api;
})();
