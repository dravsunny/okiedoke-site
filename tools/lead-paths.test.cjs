// node --test tools/lead-paths.test.cjs with Playwright installed. CHROME_EXE is optional.
// Intercept every request. No live site, mail app, real clipboard, customer or checkout.
const {test, before, after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), origin='https://studio.example.test';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
let browser;
before(async()=>{browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXE})});
after(async()=>{await browser?.close()});

async function pageFor(t,url,width=1280,javaScriptEnabled=true){
  const page=await browser.newPage({viewport:{width,height:820},javaScriptEnabled,reducedMotion:'reduce'});
  const errors=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>{
    const req=route.request(),dest=new URL(req.url());
    const file=path.resolve(root,'.'+dest.pathname.replace(/\/$/,'/index.html'));
    if(req.method()!=='GET'||dest.origin!==origin||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
      errors.push('Unexpected network request');
      return route.abort();
    }
    return route.fulfill({path:file,contentType:types[path.extname(file)]});
  });
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){
      if(window.refuseCopy)throw new Error('Clipboard denied');
      window.copied=text;
    }}});
  });
  t.after(async()=>{
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,'']);
    await page.close();
    assert.deepEqual(errors,[]);
  });
  await page.goto(origin+url);
  return page;
}
const mail=async p=>new URL(await p.locator('#brief').getAttribute('href'));
async function checkCopy(p){
  const url=await mail(p);
  assert.equal(url.protocol,'mailto:');
  assert.equal(url.pathname,'hello@okiedoke.design');
  assert.deepEqual([...url.searchParams.keys()],['subject','body']);
  const text=url.searchParams.get('body').replace(/\r\n/g,'\n');
  await p.click('#draft summary');
  assert.equal(await p.textContent('#draft-subject'),url.searchParams.get('subject'));
  assert.equal(await p.inputValue('#draft-body'),text);
  await p.click('#copy-draft');
  assert.equal(await p.evaluate(()=>window.copied),text);
  assert.match(await p.textContent('#copy-result'),/copied/);
  await p.evaluate(()=>{window.refuseCopy=true});
  await p.click('#copy-draft');
  assert.match(await p.textContent('#copy-result'),/selected/);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'draft-body');
  assert.equal(await p.evaluate(()=>document.activeElement.selectionEnd),text.length);
}
async function fits(p){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'page overflows');
}
test('all Express package pages show the attachment limit and the same question in webmail',async t=>{
  const pages={'':'file','data-cleanup/':'data','excel/':'excel','presentations/':'slides','product-descriptions/':'copy'};
  for(const [slug,service] of Object.entries(pages)){
    const p=await pageFor(t,'/express/'+slug,320,false);
    const warning=p.locator('#file-limits'), link=warning.locator('a');
    assert.ok(await warning.isVisible());
    assert.match(await warning.innerText(),/20 attachments.*package may cover fewer files.*14 MB.*20 MiB/);
    assert.match(await warning.innerText(),/before paying.*file count, types and total size.*Leave out attachments/);
    const url=new URL(await link.getAttribute('href'));
    assert.equal(url.protocol,'mailto:');
    assert.equal(url.pathname,'hello@okiedoke.design');
    assert.deepEqual([...url.searchParams],[['subject','Express · '+service+' scope']]);
    assert.deepEqual((await warning.locator('strong').allTextContents()).slice(1),[url.pathname,url.searchParams.get('subject')]);
    assert.ok(await p.evaluate(()=>!!(document.querySelector('#file-limits').compareDocumentPosition(document.querySelector('a.order')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    await fits(p);
    if(service==='data'){
      assert.match(await p.innerText('#data-standard'),/One file, one sheet/);
      for(const tier of ['basic','standard','premium']){
        const back=p.locator('#data-'+tier+' a[href="#file-limits"]');
        await back.focus();
        await p.keyboard.press('Enter');
        assert.equal(new URL(p.url()).hash,'#file-limits');
        assert.equal(await p.evaluate(()=>document.activeElement.id),'file-limits');
      }
    }
  }
});
const compare='/express/catalog-checker/compare/',example='/guides/merge-price-lists/';
test('both catalog downloads explain the real order draft and keep file help separate',async t=>{
  const order='cs_live_FictionalOnly1234';
  const receipt=await pageFor(t,'/express/thanks.html?order='+order,360);
  const draft=new URL(await receipt.getAttribute('#mail','href'));
  const subject=await receipt.textContent('#subject');
  assert.equal(draft.searchParams.get('subject'),subject);
  assert.equal(subject,'Express order '+order);
  assert.equal(draft.pathname,'hello@okiedoke.design');
  const lost=await pageFor(t,'/express/thanks.html',360);
  const help=[
    new URL(await lost.getAttribute('#no-code a','href')),
    new URL(await receipt.getAttribute('#file-help','href'))
  ];
  const input='SKU,Price\nPRIVATE-SKU,389.41\nPRIVATE-SKU,942.81';
  const single=await pageFor(t,'/express/catalog-checker/',320);
  await single.fill('#source',input);
  await single.locator('#read').press('Enter');
  // A disputed price alone must go back to the supplier, with no paid worksheet.
  await single.locator('#status').waitFor({state:'visible'});
  assert.equal(await single.isVisible('#brief'),false);
  await single.locator('#reset').press('Enter');
  await single.fill('#source',input+'\nPRIVATE-SKU,389.41');
  await single.locator('#read').press('Enter');
  const pair=await pageFor(t,compare,1280);
  for(const side of ['earlier','new']){
    await pair.setInputFiles('#'+side+'-file',{name:'SECRET-'+side+'.csv',mimeType:'text/csv',buffer:Buffer.from(input)});
    await pair.waitForSelector('#'+side+' .fields');
  }
  await pair.check('#same');
  await pair.locator('#run').press('Enter');
  for(const p of [single,pair]){
    await p.locator('#brief').waitFor({state:'visible'});
    const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#brief').press('Enter')]);
    const text=fs.readFileSync(await file.path(),'utf8');
    assert.match(text,/up to 20 files.*14 MB/);
    assert.match(text,/one new email to hello@okiedoke\.design from the address you paid with/);
    for(const id of ['mail','copy']){
      const label=(await receipt.locator('#'+id).innerText()).replace('↗','').trim();
      assert.ok(text.includes('"'+label+'"'),label);
    }
    assert.match(text,/full subject including the order code/);
    assert.match(text,/Paste your completed answers and attach your source files/);
    for(const url of help){
      assert.equal(url.pathname,draft.pathname);
      assert.ok(text.includes('subject "'+url.searchParams.get('subject')+'"'));
    }
    assert.match(text,/approximate payment time.*before sending files/);
    assert.match(text,/file types and total size.*before sending files/);
    assert.doesNotMatch(text,/reply to|cs_live_|cs_test_|undefined|PRIVATE-SKU|SECRET-|389\.41|942\.81/i);
  }
});
test('the Excel check uses the unsorted CSV and distinguishes the finished workbook',async t=>{
  const p=await pageFor(t,example,320,false);
  const exercise=p.getByRole('region',{name:'Find the second quote in Excel'});
  const rows=fs.readFileSync(path.join(root,example,'newer.csv'),'utf8').trim().split(/\r?\n/).map(s=>s.split(','));
  assert.deepEqual(rows[0],['Price','SKU','Product']);
  assert.equal(rows.length,7);
  assert.equal(await exercise.locator('code').textContent(),'=COUNTIF($B$2:$B$7,B6)');
  assert.deepEqual(rows.slice(1).filter(row=>row[1]===rows[5][1]),[['11.00','TL-20','Towel'],['12.00','TL-20','Towel']]);
  assert.deepEqual(rows.slice(5).map(row=>row[1]),['TL-20','TL-20']);
  const instructions=await exercise.innerText();
  for(const text of ['Newer CSV','column B','E2','result is 2','A6 ($11)','A7 ($12)','workbook','column C','F12']){
    assert.ok(instructions.includes(text),text);
  }
  const lesson=exercise.getByRole('link',{name:/YouTube/});
  assert.equal(await lesson.getAttribute('href'),'https://www.youtube.com/watch?v=TS5G0JpJT0g');
  assert.equal(await lesson.getAttribute('rel'),'noreferrer');
  assert.equal(await p.locator('iframe').count(),0);
  await fits(p);
  await p.emulateMedia({media:'print'});
  assert.equal(await lesson.isVisible(),false);
  const source=await p.locator('link[rel="canonical"]').getAttribute('href');
  assert.ok((await p.locator('.banner-copy').evaluate(e=>getComputedStyle(e,'::after').content)).includes(source.slice(8)));
  const routes=await p.locator('.next .actions a').evaluateAll(links=>links.map(e=>[
    e.getAttribute('href'),e.offsetHeight>0,getComputedStyle(e,'::after').content.includes('okiedoke.design')
  ]));
  assert.deepEqual(routes,[[compare,true,true],['/express/data-cleanup/#data-premium',true,true],[compare+'#merge-question',true,true]]);
});
const question='Can you merge my supplier lists and flag conflicting prices?\n\nFile types ____\nApproximate total rows ____\nWhat I need back ____\nHow often I get new lists ____';
async function verifyQuestion(p){
  const draft=new URL(await p.getAttribute('#question-mail','href'));
  assert.equal(draft.protocol,'mailto:');
  assert.equal(draft.pathname,'hello@okiedoke.design');
  assert.deepEqual([...draft.searchParams.keys()],['subject','body']);
  assert.equal(draft.searchParams.get('subject'),'Supplier list question');
  // Webmail users who start a new message need the same fields without opening a mail app.
  for(const text of [draft.pathname,draft.searchParams.get('subject')]){
    assert.ok(await p.locator('#merge-question').getByText(text,{exact:true}).isVisible(),text);
  }
  assert.equal(draft.searchParams.get('body').replaceAll('\r\n','\n'),question);
  assert.equal(await p.textContent('#question-body'),question);
  await fits(p);
}
test('tutorial visitors can find the Excel guide on the first screen and ask without JavaScript',async t=>{
  const p=await pageFor(t,'/guides/',320,false);
  const link=p.locator('.lead a[href="'+example+'"]');
  assert.match(await link.textContent(),/Merge two price lists by SKU/);
  for(const width of [320,375,768,1024,1440]){
    await p.setViewportSize({width,height:width<400?568:768});
    await fits(p);
    assert.ok(await link.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'below fold at '+width);
  }
  await link.click();
  assert.equal(p.url(),origin+example);
  assert.equal(await p.getAttribute('.next a[href*="data-premium"]','href'),'/express/data-cleanup/#data-premium');
  await p.setViewportSize({width:320,height:640});
  await fits(p);
  await p.click('.next a[href$="#merge-question"]');
  assert.equal(p.url(),origin+compare+'#merge-question');
  assert.equal(await p.isVisible('#copy-question'),false);
  await verifyQuestion(p);
});
test('the sample offers help without checkout and lets people copy or select the public question',async t=>{
  const p=await pageFor(t,compare+'#example',320);
  assert.equal(await p.isVisible('#help'),false);
  assert.equal(await p.getAttribute('#scope','href'),null);
  await p.click('#output > a[href="#merge-question"]');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'merge-question');
  await verifyQuestion(p);
  assert.equal(await p.evaluate(()=>window.copied),undefined);
  await p.click('#copy-question');
  assert.equal(await p.evaluate(()=>window.copied),question);
  await p.evaluate(()=>{window.refuseCopy=true});
  await p.click('#copy-question');
  assert.match(await p.textContent('#question-status'),/selected/);
  assert.equal(await p.evaluate(()=>getSelection().toString()),question);
});
test('the same public question stays separate from both eligible and oversized supplier files',async t=>{
  const p=await pageFor(t,compare,1280);
  for(const rows of [2,5001]){
    for(const [list,amount] of [['earlier','389.41'],['new','942.81']]){
      const csv=['SKU,Price',...Array.from({length:rows},(_,i)=>'PRIVATE-'+i+','+amount)].join('\n');
      await p.setInputFiles('#'+list+'-file',{name:'Private-'+list+'.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
      await p.waitForSelector('#'+list+' .fields');
    }
    await p.check('#same');
    await p.click('#run');
    await p.check('#values');
    assert.match(await p.textContent('#matches'),/PRIVATE-0/);
    const eligible=2*rows<=10000;
    assert.equal(await p.isVisible('#brief'),eligible);
    assert.equal(await p.getAttribute('#scope','href'),eligible?'/express/data-cleanup/#data-premium':'#lists');
    assert.equal(await p.isVisible('#format-help'),!eligible);
    assert.equal(await p.isVisible('#output > a[href="#merge-question"]'),true);
    await p.click(eligible?'#output > a[href="#merge-question"]':'#format-help a');
    await verifyQuestion(p);
    await p.click('#copy-question');
    assert.equal(await p.evaluate(()=>window.copied),question);
    await p.click('#again');
  }
});
test('a clean CSV can still need a store check, with no file data in the guide link',async t=>{
  const p=await pageFor(t,'/express/catalog-checker/',320);
  await p.fill('#source','SKU,Price\nPRIVATE-00107,13.81');
  await p.locator('#read').press('Enter');
  const path='/guides/duplicate-sku-prices/#store-warning';
  const help=p.locator('#detail a[href="'+path+'"]');
  await help.waitFor({state:'visible'});
  assert.match(await p.textContent('#status'),/No flags/);
  assert.equal(await help.getAttribute('target'),'_blank');
  assert.deepEqual((await help.getAttribute('rel')).split(' ').sort(),['noopener','noreferrer']);
  const guide=await pageFor(t,path,320,false);
  const answer=guide.locator('#store-warning');
  assert.ok(await answer.locator('p').first().isVisible());
  assert.deepEqual(await answer.locator('a').evaluateAll(links=>links.map(a=>a.hostname)),
    ['help.shopify.com','woocommerce.com']);
  for(const width of [320,390,768,1280]){
    await guide.setViewportSize({width,height:740});
    await fits(guide);
  }
  await guide.locator('.below a[href="'+example+'"]').press('Enter');
  assert.equal(guide.url(),origin+example);
  assert.ok(await p.isVisible('#save'));
  assert.match(await p.textContent('#status'),/No flags/);
});
test('estimates and email drafts agree across both markets, services and all care plans',async t=>{
  const p=await pageFor(t,'/#estimate');
  await checkCopy(p);
  const prices={USD:[500,750,99,199,399],AUD:[750,1100,149,299,599]};
  for(const [market,row] of Object.entries(prices)){
    const money=n=>market+' '+n.toLocaleString('en-US');
    await p.selectOption('#market',market);
    for(const [index,project] of ['website','managed'].entries()){
      await p.selectOption('#project',project);
      assert.equal(await p.textContent('#draft-subject'),'New project - '+(index?'Managed Lead Catcher':'Business website'));
      assert.equal(await p.isVisible('#pilot-option'),market==='USD' && index===1);
      assert.equal(await p.isVisible('#website-guide'),market==='USD' && index===0);
      for(const [i,plan] of ['basic','web','growth'].entries()){
        await p.selectOption('#plan',plan);
        const setup=row[index],monthly=row[i+2],total=setup+6*monthly;
        for(const [field,n] of Object.entries({setup,deposit:setup/2,monthly,total})){
          assert.equal(await p.textContent('#'+field),money(n));
          assert.ok((await p.inputValue('#draft-body')).includes(money(n)));
        }
        const draft=(await mail(p)).searchParams.get('body');
        assert.equal(draft.replace(/\r\n/g,'\n'),await p.inputValue('#draft-body'));
        assert.ok(draft.includes('Six-month minimum '+money(total)));
        assert.equal(await p.textContent('#copy-result'),'');
      }
    }
  }
  for(const [goal,text] of [['quote','request an estimate'],['booking','ask for an appointment'],['call','request a callback'],['','help choosing']]){
    await p.selectOption('#goal',goal);
    assert.ok((await p.inputValue('#draft-body')).includes(text));
  }
  await p.click('.banner [data-project="website"]');
  assert.equal(await p.inputValue('#project'),'website');
  await p.click('[data-project="managed"]');
  await p.click('[data-care="basic"]');
  assert.equal(await p.textContent('#total'),'AUD 1,994');
});
test('the office demo copies only the public example with a manual fallback',async t=>{
  const p=await pageFor(t,'/lead-catcher/?job=private#demo',320);
  await p.selectOption('#responder','prospects');
  await p.click('#office summary');
  await p.click('#copy-demo');
  const url='https://okiedoke.design/lead-catcher/#demo';
  assert.equal(await p.evaluate(()=>window.copied),url);
  assert.equal(await p.inputValue('#demo-link'),url);
  assert.equal(await p.isVisible('#ask'),false);
  await p.evaluate(()=>{window.refuseCopy=true});
  await p.click('#copy-demo');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'demo-link');
  assert.equal(await p.evaluate(()=>document.activeElement.selectionEnd),url.length);
  await fits(p);
});
test('pilot explains callback ownership without offering new prospects or reserving a spot',async t=>{
  const p=await pageFor(t,'/lead-catcher/#pilot',360);
  await checkCopy(p);
  for(const [key,answer] of [['owner','myself'],['office','Our office'],['shared','take turns'],['unassigned','haven’t decided'],['','Business and state']]){
    await p.selectOption('#responder',key);
    const url=await mail(p),body=url.searchParams.get('body');
    assert.equal(url.searchParams.get('subject'),'Lead Catcher roofing pilot');
    assert.ok(body.includes(answer));
    assert.match(body,/\$29.*30 free days.*cancel/);
    assert.doesNotMatch(body,/sign me up|alex@|\/a\/|\/o\/|123 Example/i);
    assert.equal(body.replace(/\r\n/g,'\n'),await p.inputValue('#draft-body'));
    assert.equal(await p.textContent('#copy-result'),'');
    await fits(p);
  }
  await p.selectOption('#responder','prospects');
  assert.equal(await p.isVisible('#ask'),false);
  assert.equal(await p.isVisible('#mismatch'),true);
  await p.selectOption('#responder','office');
  assert.equal(await p.isVisible('#ask'),true);
  assert.equal(await p.isVisible('#mismatch'),false);
  assert.doesNotMatch(await p.inputValue('#draft-body'),/take turns|myself/);
});
test('callback simulation reaches each end, resets, and hands off to the pilot by keyboard',async t=>{
  const p=await pageFor(t,'/lead-catcher/#demo',390);
  const next=()=>p.locator('#next').press('Enter'),alternate=()=>p.locator('#alternate').press('Enter');
  await next();await next();
  assert.match(await p.textContent('#copy'),/private request/);
  await next();
  assert.equal(await p.textContent('#subject'),'Follow-up stopped');
  await alternate();
  assert.equal(await p.textContent('#subject'),'One follow-up is due');
  await p.click('#reset');
  assert.equal(await p.textContent('#progress'),'Step 1 of 4');
  await next();await next();await alternate();await next();
  assert.equal(new URL(p.url()).hash,'#pilot');
  assert.equal(await p.evaluate(()=>document.activeElement===document.querySelector('#pilot h2')),true);
});
test('phone and desktop layouts, fallback contact with scripting off',async t=>{
  for(const route of ['/', '/lead-catcher/']){
    const p=await pageFor(t,route);
    for(const width of [320,375,768,820,1024,1440]){
      await p.setViewportSize({width,height:800});
      await fits(p);
    }
    const noJs=await pageFor(t,route,340,false);
    assert.equal((await mail(noJs)).pathname,'hello@okiedoke.design');
    assert.equal(await noJs.isVisible('#draft'),false);
    assert.equal(await noJs.isVisible(route==='/'?'#total':'#tour'),true);
    await fits(noJs);
  }
});
