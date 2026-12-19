// Pure, bounded checks. No network, storage, code evaluation or spreadsheet formulas.
(function () {
  'use strict';
  const limit = 5 * 1024 * 1024;
  const sample = [
    'SKU,Product,Color,Price',
    '00107,"Enamel mug, 12 oz",Ink,18.00',
    '00107,"Enamel mug, 12 oz",Ink,16.00',
    '00108,"Enamel mug, 12 oz",Cedar,18.00',
    'BK-40,Field book,Pine,14.00',
    'BK-40,Field book,Pine,14.00',
    'PN-04,Sketch pencil,Ochre,',
    'PN-05,Sketch pencil,Navy,3.50',
    'AC-41,Canvas pouch,Natural,22.00'
  ].join('\r\n');
  const errors = {
    blank: ['Missing SKU', 'Look up the identifier in the source. Some extra image rows or custom products can legitimately have no SKU.'],
    spaces: ['Space around SKU', 'Check whether the spaces are intentional before trimming. Keep leading zeros.'],
    lookalike: ['Similar SKU spellings', 'Check letter case, invisible characters and leading zeros against the supplier’s original. We kept these codes separate.'],
    exponent: ['SKU looks like an exponent', 'Compare with the supplier’s original. If the spreadsheet rounded a long code, formatting it again cannot restore lost digits.'],
    duplicate: ['Exact repeat', 'Every field matches another row. Check whether each row represents a separate item or location before removing a copy.'],
    shared: ['SKU on different rows', 'Check variants, lots and locations. A shared identifier alone does not prove a duplicate.'],
    conflict: ['Different prices for one SKU', 'Compare currency, pack size, variant and selling period. Confirm which price belongs to each item.'],
    missing: ['Missing price', 'Check the price list. Never silently treat a blank as zero.'],
    price: ['Unclear price', 'Check separators, negative amounts and text. This value was left out of the price comparison.'],
    zero: ['Zero price', 'Confirm the product is intentionally free.']
  };
  // The browser can read more formats than the paid cleanup service. Carry
  // only fixed advice into the result, never a file name or a cell value.
  // The order reader checks three delimiters independently. Stream the other
  // interpretations too, without making more copies of the parsed table.
  function needsReview(text,delimiter) {
    let quoted=false, closed=false, prefix=true, size=0;
    for (const ch of text) {
      if (quoted) {
        if (ch==='"') { quoted=false; closed=true; continue; }
      } else if (closed && ch==='"') {
        quoted=true; closed=false; // a literal quote in a quoted field
      } else if (ch===delimiter || ch==='\r' || ch==='\n') {
        closed=false; prefix=true; size=0;
        continue;
      } else if (closed) {
        if (delimiter===',') return true; // only the comma reader is strict
        closed=false;
      } else if (size===0 && ch==='"') {
        quoted=true;
        continue;
      }
      if (++size>1048576) return true;
      if (prefix && !/\s/.test(ch)) {
        if ('=+-@＝＋－＠'.includes(ch)) return true;
        prefix=false;
      }
    }
    return quoted && delimiter===',';
  }
  const cellReview='Some cells may prevent us from processing this file. Keep the original values. Ask about the format before paying, without sending the file or any rows.';
  function orderNote(filename,text) {
    if (/[\x7f-\x9f]/.test(text) || /^\s*sep\s*=/i.test(text) ||
        [',',';','\t'].some(delimiter=>needsReview(text,delimiter))) {
      return cellReview;
    }
    if (filename && !/\.csv$/i.test(filename)) return 'TSV and text tables work for this free check. For paid cleanup, export a copy as CSV or Excel with product codes stored as text. Recheck a CSV copy before ordering.';
    // The fulfillment queue accepts a narrower set than the local CSV reader.
    if (filename && (filename.length>120 || !/^[A-Za-z0-9][A-Za-z0-9 _.-]*\.[cC][sS][vV]$/.test(filename) ||
        /\.\.|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\s*\.|$)/i.test(filename))) {
      return 'Save a copy with a simpler name such as stock-2.csv and check it again before ordering. Start with a letter or number. Use only English letters, numbers, spaces, single dots, hyphens and underscores. Keep the name within 120 characters including .csv.';
    }
    return '';
  }
  function parse(input,filename='',separator) {
    if (typeof input !== 'string' || input.length > limit || new TextEncoder().encode(input).length > limit) throw Error('Choose a file or paste up to 5 MiB of text.');
    const text = input.replace(/^\uFEFF/, '');
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) throw Error('This does not look like a text export. Save a UTF-8 CSV first.');
    // A comma in a heading can be punctuation, even in a tab or semicolon table.
    const counts=new Map([[',',0],['\t',0],[';',0]]);
    let inside = false;
    for (const c of text) {
      if (c === '"') inside = !inside;
      if (!inside && /[\r\n]/.test(c)) break;
      if (!inside && counts.has(c)) counts.set(c,counts.get(c)+1);
    }
    const found=[...counts.keys()].filter(c=>counts.get(c)>0);
    let sep=separator;
    if (sep!==undefined && !found.includes(sep)) throw Error('Choose a separator used in your headings.');
    if (sep===undefined && found.length>1) {
      // Try the same quote and record rules without keeping additional tables.
      // A size limit is not proof that the other separator is correct.
      const options=found.filter(c=>{
        try { readTable(text,c,true); return true; }
        catch(e) {
          if (e instanceof SyntaxError) return false;
          if (e instanceof RangeError) return true;
          throw e;
        }
      });
      if (!options.length) throw Error('No separator gives a consistent table. Check the column count and quotation marks in each row.');
      // A stray field can break the intended layout while decimal commas
      // still make a neat two-column table. Never silently pick that fallback.
      const strongest=Math.max(...counts.values());
      const mismatch=!options.some(c=>counts.get(c)===strongest);
      if (options.length>1 || mismatch) {
        const error=Error(mismatch?'The headings and rows disagree. Which separator does your source use?':
          'More than one separator fits. Which character separates your columns?');
        error.separators=mismatch?found:options;
        throw error;
      }
      sep=options[0];
    }
    const table=readTable(text,sep??found[0]??',');
    return {...table,orderNote:orderNote(filename,text)};
  }
  function readTable(text,sep,probe=false) {
    const rows = [];
    let row=[], value='', quoted=false, closed=false, cells=0, header, record=1, empty=0, dataRows=0;
    function field() {
      if (row.length >= 250 || ++cells > 1000000) throw RangeError('Use at most 250 columns and 1 million cells. Export just the columns you need.');
      row.push(value);
      value=''; closed=false;
    }
    function finish() {
      field();
      if (!header) {
        if (!row.some(v=>v.trim())) throw SyntaxError('Start with a header row, for example SKU, Product, Price.');
        header = row;
      } else if (row.every(v=>!v.trim())) {
        empty++;
      } else {
        if (row.length!==header.length) throw SyntaxError('Record '+record+' has '+row.length+' fields. Expected '+header.length+'. Check separators and quotation marks.');
        if (++dataRows>10000) throw RangeError('This file has over 10,000 data rows. No partial report was made. Check the scope before ordering.');
        if (!probe) rows.push({n:record, cells:row});
      }
      row=[]; record++;
    }
    for (let i=0;i<text.length;i++) {
      const c=text[i];
      if (quoted) {
        if (c!=='"') value+=c;
        else if (text[i+1]==='"') {value+='"';i++;}
        else {quoted=false;closed=true;}
      } else if (c===sep) field();
      else if (c==='\n'||c==='\r') {
        finish();
        if (c==='\r' && text[i+1]==='\n') i++;
      } else if (closed || (c==='"' && value!=='')) {
        throw SyntaxError('Check quotation marks in record '+record+'. Double any quote inside a quoted field.');
      } else if (c==='"') quoted=true;
      else value+=c;
    }
    if (quoted) throw SyntaxError('Record '+record+' has an unclosed quote. Check the original export.');
    if (value || row.length || closed) finish();
    if (!dataRows) throw SyntaxError('Include column headings and at least one product row.');
    return {header,rows,empty};
  }
  function guess(header, keys, ambiguous=-1) {
    const candidates = header.map((h,i)=>keys.includes(h.trim().toLowerCase().replace(/[\s_-]+/g,''))?i:-1).filter(i=>i>=0);
    return candidates.length>1?ambiguous:(candidates[0]??-1);
  }
  function columns(header) {
    return {
      sku:guess(header,['sku','variantsku','productsku','itemcode','stockkeepingunit','itemsku']),
      // null means the user needs to decide. -1 deliberately skips price checks.
      price:guess(header,['price','variantprice','sellingprice','retailprice','saleprice','regularprice','unitprice'],null)
    };
  }
  // No rounding or inferred currency conversion. More than two decimal places are ambiguous.
  function amount(raw) {
    let v=raw.trim().replace(/^[$€£]\s*/,'');
    if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(v)) v=v.replaceAll(',','');
    if (!v) return raw.trim()?'price':'missing';
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(v)) return 'price';
    const [whole, fraction='']=v.split(/[.,]/);
    return whole.replace(/^0+(?=\d)/,'')+'.'+fraction.padEnd(2,'0');
  }
  // For spotting similar spellings only. An equal hint never proves identity.
  function skuHint(id) {
    const cleaned=id.normalize('NFKC').replace(/[\u200b-\u200d\u2060\ufeff]/g,'').toUpperCase();
    return /^\d+$/.test(cleaned)?cleaned.replace(/^0+(?=\d)/,''):cleaned;
  }
  function inspect(table, sku, price=-1) {
    const valid = i=>Number.isInteger(i) && i>=0 && i<table.header.length;
    if (!valid(sku)) throw Error('Choose the column that holds your SKUs.');
    if (price===null) throw Error('Several price columns match. Choose one to compare or select “Skip price checks”.');
    if (price!==-1 && (!valid(price) || price===sku)) throw Error('Choose different SKU and price columns, or skip the price check.');
    const flagged=new Map(), group=new Map(), similar=new Map(), currencies=new Set(), results=[];
    if (price!==-1) {
      for (const {cells} of table.rows) {
        const symbol=cells[price].trim().match(/^[$€£]/);
        if (symbol) currencies.add(symbol[0]);
      }
      if (currencies.size>1) throw Error('More than one currency symbol found. Use a single currency or skip price checks.');
    }
    const flag=(n,code)=>{
      if (!flagged.has(n)) flagged.set(n,new Set());
      flagged.get(n).add(code);
    };
    for (const {n,cells} of table.rows) {
      const id=cells[sku].trim();
      if (!id) flag(n,'blank');
      if (id && id!==cells[sku]) flag(n,'spaces');
      if (/^[+-]?\d+(?:[.,]\d+)?e[+-]?\d+$/i.test(id)) flag(n,'exponent');
      const money=price===-1?null:amount(cells[price]);
      if (money==='missing'||money==='price') flag(n,money);
      if (money==='0.00') flag(n,'zero');
      if (!id) continue;
      // A hint, never a join key. Ignore padding only on all-numeric codes.
      const loose=skuHint(id);
      if (!similar.has(loose)) similar.set(loose,new Set());
      similar.get(loose).add(id);
      if (id!==id.replace(/[\u200b-\u200d\u2060\ufeff]/g,'')) flag(n,'lookalike');
      if (!group.has(id)) group.set(id,[]);
      group.get(id).push({n,cells,money});
    }
    for (const keys of similar.values()) {
      if (keys.size>1) for (const key of keys) for (const item of group.get(key)) flag(item.n,'lookalike');
    }
    // Keep matching record numbers together without exposing identifiers or prices.
    const matches={duplicate:[], conflict:[]};
    for (const items of group.values()) {
      if (items.length<2) continue;
      const lines=new Map(), prices=new Set();
      for (const {n,cells,money} of items) {
        const key=JSON.stringify(cells);
        if (!lines.has(key)) lines.set(key,[]);
        lines.get(key).push(n);
        if (money && !['price','missing'].includes(money)) prices.add(money);
      }
      for (const refs of lines.values()) {
        if (refs.length<2) continue;
        matches.duplicate.push(refs);
        for (const n of refs) flag(n,'duplicate');
      }
      const conflict=[];
      for (const {n,money} of items) {
        if (prices.size>1 && prices.has(money)) {
          flag(n,'conflict');
          conflict.push(n);
        }
        else if (lines.size>1) flag(n,'shared');
      }
      if (conflict.length) matches.conflict.push(conflict);
    }
    for (const [code,[title,detail]] of Object.entries(errors)) {
      const refs=table.rows.filter(r=>flagged.get(r.n)?.has(code)).map(r=>r.n);
      if (!refs.length) continue;
      const finding={code,title,detail,refs};
      if (matches[code]?.length>1) finding.groups=matches[code].sort((a,b)=>a[0]-b[0]);
      results.push(finding);
    }
    // Use the same one-based positions as the two selectors. Header text and
    // the file name must never be copied into a report or a worksheet.
    return {total:table.rows.length, empty:table.empty, count:flagged.size, checksPrice:price!==-1,
      skuColumn:sku+1,priceColumn:price===-1?null:price+1,results,orderNote:table.orderNote};
  }
  function checkedColumns(r) {
    return 'This check used column '+r.skuColumn+' for SKUs'+
      (r.checksPrice?' and column '+r.priceColumn+' for prices.':'. Price checks were skipped.')+
      ' Count from 1 at the left of the file or pasted table you checked. Positions may differ in other sheets.';
  }
  function report(r) {
    const lines=[
      'OKIEDOKE   /   PRODUCT CSV REVIEW',
      r.total+' data rows, '+r.count+' to review. Empty lines skipped: '+r.empty+'.',
      checkedColumns(r),
      'SKU comparison is case-sensitive after trimming outside spaces.',
      ...(r.checksPrice?['Prices compared as written, without currency or unit conversion.']:[]),
      'Record 1 is the header. A quoted line break stays inside its record.',
      'Checks are limited. This is not an approval to import, merge or delete.',
      ''
    ];
    const excluded=r.results.filter(x=>x.code==='price'||x.code==='missing').reduce((sum,x)=>sum+x.refs.length,0);
    if (excluded) lines.push('Missing or unclear prices excluded from comparison: '+excluded+'.','');
    for (const x of r.results) {
      lines.push(x.title+' ('+x.refs.length+')');
      if (x.groups) x.groups.forEach((refs,i)=>lines.push('Set '+(i+1)+': Records '+refs.join(', ')));
      else lines.push('Records '+x.refs.join(', '));
      lines.push(x.detail,'');
    }
    if (!r.count) lines.push('No flags in the selected checks. Verify variants, currency and platform requirements separately.','');
    if (r.orderNote) lines.push('Before ordering',r.orderNote,'');
    return lines.concat('https://okiedoke.design/express/catalog-checker/').join('\r\n');
  }
  // A price dispute, absent identifier or variant needs a store decision.
  // Only a possible formatting task, repeat or requested merge suggests a tier.
  function route(r,combined=null) {
    if (combined!==null) {
      if (!Number.isSafeInteger(combined) || combined<=r.total) return 'invalid';
      if (combined>10000) return 'larger';
      return r.orderNote?'review':'premium';
    }
    if (!r.count) return 'clear';
    if (!r.results.some(x=>x.code==='duplicate'||x.code==='spaces')) return 'source';
    if (r.orderNote) return 'review';
    return r.total>3000?'premium':'standard';
  }
  // Build a preview using counts and a fixed vocabulary. Never use a file name,
  // column name, value or individual record number in a pre-purchase question.
  function cadenceText(frequency) {
    if (!Number.isInteger(frequency)) return '';
    return ['This is a one-time job.','I get a new batch weekly.','I get a new batch monthly.','Batches arrive as needed.'][frequency]||'';
  }
  // A format hold is separate from a package recommendation. Keep the note
  // useful even when no duplicate was found, and disclose only a size range.
  function formatQuestion(r,combined,frequency) {
    if (r.orderNote!==cellReview || route(r,combined)==='invalid') return '';
    const cadence=cadenceText(frequency);
    if (!cadence) return '';
    const total=combined??r.total;
    const size=total>10000?'more than 10,000':total>3000?'3,001 to 10,000':'up to 3,000';
    return [
      'The Okiedoke catalog checker asked me to check the cell format before paying.',
      'The batch has '+size+' data rows '+(combined===null?'in one file.':'across files or sheets. Only one file was checked.')+' '+cadence,
      'How should I prepare a copy without changing the original values?'
    ].join('\r\n');
  }
  function question(r,combined,frequency) {
    if (r.orderNote) return '';
    const tier=route(r,combined);
    if (!['standard','premium','larger'].includes(tier)) return '';
    const cadence=cadenceText(frequency);
    if (!cadence) return '';
    const scope=combined===null?'I need one sheet in one file cleaned up.':
      'I need to clean and merge '+(tier==='larger'?'more than 10,000':combined.toLocaleString('en-US'))+' rows across files or sheets.';
    const ask=tier==='larger'?'Is a batch this size possible?':
      'Would '+(tier==='standard'?'Standard':'Premium')+' cover this batch?';
    return [
      'I used the Okiedoke catalog checker. '+ask,
      scope+' '+cadence,
      'The checker flagged '+r.count+' of '+r.total+' data '+(r.total===1?'row':'rows')+' in the file I checked.',
      'https://okiedoke.design/express/data-cleanup/#'+(tier==='larger'?'packages':'data-'+tier)
    ].join('\r\n');
  }
  // Match express/thanks.html without putting a live order code in a download.
  const orderInstructions=[
    'Fill this in locally. Saving a worksheet does not place an order.',
    'Use up to 20 files. Aim for 14 MB or less in total. Leave out sensitive information and account access.',
    'For more or larger files, ask hello@okiedoke.design before paying. Leave out attachments.',
    '',
    'AFTER PAYMENT',
    'Send one new email to hello@okiedoke.design from the address you paid with. Choose the case that fits.',
    '',
    'Order code and files ready? Choose "Open email draft" on the checkout return page. For webmail, use "Copy subject" on that page.',
    'Keep the full subject including the order code. Paste your completed answers and attach your source files in that email.',
    '',
    'Receipt but no code? Use the subject "Express order". Give only the approximate payment time. Wait for us to match the order before sending files.',
    '',
    'Have a code but need help with file limits? Use the subject "Express order file help". List only the file types and total size. Wait for instructions before sending files.'
  ].join('\r\n');
  function brief(r,combinedCount) {
    if (r.orderNote) return '';
    return [
      'OKIEDOKE EXPRESS   /   CATALOG CLEANUP',
      orderInstructions,
      '', 'Source: Okiedoke catalog checker. This file: '+r.total+' data rows, '+r.count+' flagged.',
      checkedColumns(r),
      combinedCount?'I have multiple files or sheets. Total data rows across all files: '+combinedCount:'One file. Total rows including any other sheets: ____',
      'What I want changed: ____',
      'Which column or combination of columns identifies the same item: ____',
      'Which exact repeats should be removed, if any: ____',
      'Fields to preserve as text, including leading zeros: ____',
      'Currency, units and formatting: ____',
      'Keep conflicting values for my review. Do not guess missing values.',
      combinedCount?'How files should be joined and the field to summarize: ____':'Example of a correctly formatted row: ____',
      'Output format (Excel or CSV): ____',
      '', 'Review the original records. The free checker does not confirm errors or authorize changes.',
      ...r.results.map(x=>x.title+' · '+x.refs.length+' records')
    ].join('\r\n');
  }
  const api=Object.freeze({sample,limit,parse,columns,inspect,report,brief,orderInstructions,route,question,formatQuestion,amount,skuHint});
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else window.CatalogCheck=api;
})();
