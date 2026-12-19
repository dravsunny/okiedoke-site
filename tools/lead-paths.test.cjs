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
