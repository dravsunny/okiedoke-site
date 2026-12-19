// Builds the Express store and one static page per service.
// The shared sitemap also contains guides and video metadata. Leave it intact.
// Prices, delivery times, inclusions and Stripe links come from express/index.html
// (its LINKS and CATALOG), so the store stays the single source of truth.
// Run from the site root after any change to the store: node tools/express-pages.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const store = fs.readFileSync(path.join(root, "express/index.html"), "utf8");
const grab = (name, open, close) => {
  const start = store.indexOf(`const ${name} = ${open}`);
  if (start < 0) throw new Error(`${name} not found in express/index.html`);
  const from = store.indexOf(open, start);
  const end = store.indexOf(`${close};`, from);
  return new Function(`return ${store.slice(from, end + 1)}`)();
};
const LINKS = grab("LINKS", "{", "}");
const CATALOG = grab("CATALOG", "[", "]");
const sampleFiles = `<div class="sample-files"><a class="textlink" href="/express/catalog-checker/stock-clean.csv" download>Sample CSV</a><a class="textlink" href="/express/catalog-checker/changes.txt" download>Change log (.txt)</a></div>`;
const dataPrices = CATALOG.find(s => s.id === "data").pk.map(t => t[1]);
const tiers = ["basic", "standard", "premium"];

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Search-facing copy per service. Every claim here must match the gig rules in
// fiverr-orders/gigs/*.md and the Express terms (terms.html section 13).
const PAGES = {
  excel: {
    slug: "excel",
    short: "Spreadsheets",
    title: "Excel and Google Sheets help at a fixed price",
    description: "Broken formulas fixed, trackers and dashboards built, and Apps Script or VBA automation, at fixed prices from $35. Pay online, send your file and get it back by email.",

    intro: "Broken formulas, a tracker you keep meaning to build, or a dashboard your team will actually open. Send your file and tell us what it should do. You get a working workbook back by email.",
    asks: ["Fix wrong totals, #REF! or #N/A errors", "Lookups and summaries with XLOOKUP, SUMIFS and COUNTIFS", "Budget, sales, inventory or project trackers", "Dashboards with charts and dropdowns", "Apps Script or VBA to automate a repetitive task (Full workbook)"],
    gets: ["Formulas instead of typed-in numbers, so the workbook keeps working when your data changes", "Your original data kept unchanged on its own sheet", "Bold, frozen headers and proper money, date and percentage formats", "Full workbook: the automation as a separate script file with install notes, and a one-page how-to guide. We never hide macros inside the workbook."],
    send: ["Your file (.xlsx or .csv). Download Google Sheets as .xlsx.", "What it should do, in a few sentences", "An example of the result you expect, if you have one"],
  },
  slides: {
    slug: "presentations",
    short: "Presentations",
    title: "PowerPoint and Google Slides presentation design at a fixed price",
    description: "Clean, consistent PowerPoint decks built from your notes, document or old slides, at fixed prices from $40. Opens in Google Slides too. Pay online, send your content, get the deck by email.",

    intro: "Send your notes, a document or an old deck. You get back a clean, consistent PowerPoint file that also opens in Google Slides.",
    asks: ["Pitch and sales decks", "Reports and investor updates", "Training and workshop slides", "Tidying up an existing deck that has grown messy"],
    gets: ["A 16:9 PowerPoint file, one clear point per slide", "Your colors, fonts and logo if you send them, or a clean neutral style if not", "Business deck and Full presentation: charts built from your numbers that stay editable, and a matching template for new slides", "Full presentation: speaker notes for every slide"],
    send: ["Your content: notes, a document or your current slides", "The numbers behind any charts", "Your logo, brand colors and any images you want used. We only use images you provide."],
  },
  data: {
    slug: "data-cleanup",
    short: "Data cleanup",
    title: "Data cleanup and PDF to Excel conversion at a fixed price",
    description: `Get a cleaned CSV or Excel file with a change log. Conversion starts at $${dataPrices[0]} USD. Duplicate removal and formatting start at $${dataPrices[1]}. See a sample catalog and compare packages.`,
    intro: `Convert a PDF table from $${dataPrices[0]} USD, or have us remove confirmed duplicates and tidy a spreadsheet from $${dataPrices[1]}. You get the file and a record of what changed.`,
    asks: ["PDF tables to Excel or CSV", "Removing duplicate rows (Standard and Premium)", "One date format, consistent capitalization, trimmed spaces (Standard and Premium)", "Splitting or merging columns", "Merging several files into one (Premium)"],
    gets: ["A clean .xlsx file, or .csv if you prefer", "A list of each change and how many rows it affected: a Changes sheet, or Changes.txt with CSV", "A Check column flagging rows worth a second look. We never invent or fill in missing data.", "Premium: a summary sheet with row counts before and after"],
    send: ["Your files (.xlsx, .csv or .pdf). Only PDFs with selectable text can be converted.", "What clean means for you, such as the date format and which column identifies a duplicate", "Excel or CSV for the result"],
  },
  copy: {
    slug: "product-descriptions",
    short: "Product descriptions",
    title: "Product descriptions for Shopify, Amazon and Etsy at a fixed price",
    description: "Distinct, accurate product descriptions in your brand voice, from $25 for 5 products. Larger packages add SEO titles, bullets, tags and a Shopify import file. Pay online, send your product details, get them by email.",

    intro: "Send your product details and a few words about your brand. You get distinct, accurate descriptions back, ready to paste into your store.",
    asks: ["New listings that need descriptions", "Thin or copied descriptions you want rewritten", "SEO titles and bullet points", "Full listings with tags: a Shopify import file, or a sheet to copy into Amazon or Etsy"],
    gets: ["Descriptions written only from the details you give us. We never invent materials, sizes or claims.", "Each description written for its product, not a template with the name swapped", "10 products: an SEO title and 5 bullets each", "10 full listings: titles, bullets and tags, in a Shopify import file or a spreadsheet for Amazon or Etsy"],
    send: ["Your product list with the details for each one, such as materials, sizes and features", "Your platform: Shopify, Amazon, Etsy or another", "A few words or examples of your brand voice, and any keywords you want used"],
  },
};

const FAQ = [
  ["When does the delivery time start?", "When we have your files and instructions. If something essential is missing, we'll email you a question before starting."],
  ["Do you use AI?", "Yes. We use AI tools to work quickly, and every file goes through automated quality checks before delivery. Anything that fails them is held for a person to review, and we'll then deliver it or refund you in full."],
  ["Can I ask for changes?", "Yes. Reply to the delivery email. Each package includes the number of revisions shown above."],
  ["What if you can't do it?", "If we can't deliver what you ordered, you get a full refund."],
  ["What happens to my files?", "We delete your files, your email's attachments and our deliverables 30 to 32 days after the last delivery on your order, including any revisions. You own the files we deliver once paid for."],
  ["What can't you help with?", "School or college assignments, and files containing sensitive personal data such as health records, government ID numbers, bank or card numbers or passwords."],
];

const BASE = "https://okiedoke.design";
const samples = {
  excel: {
    title: "Fix a spreadsheet or build a tracker",
    proof: "See the formula tests",
    brief: "I need a weekly total that changes when I edit the number of units.",
    name: "Saturday market",
    tier: 0,
    preview: `<table><caption>Weekly sales · USD</caption>
    <thead><tr><th>Item</th><th>Units</th><th>Price</th><th>Sales</th></tr></thead>
    <tbody><tr><th>Mugs</th><td>12</td><td>$18</td><td>$216</td></tr>
    <tr><th>Bowls</th><td>8</td><td>$24</td><td>$192</td></tr>
    <tr><th>Vases</th><td>4</td><td>$32</td><td>$128</td></tr></tbody>
    <tfoot><tr><th colspan="3">Weekly total</th><td>$536</td></tr></tfoot></table>
    <p class="formula">=SUMPRODUCT(B2:B4,C2:C4)</p>`,
  },
  slides: {
    title: "Turn your notes into a presentation",
    proof: "See both slides",
    brief: "Show how our two market days compare. Saturday sold 24 pieces and Sunday sold 18.",
    name: "Market weekend",
    tier: 1,
    preview: `<div class="slide-art"><p>Studio report &nbsp; / &nbsp; 01</p>
    <h2>Saturday sold a third more pieces than Sunday</h2>
    <div class="bar"><span>Sat</span><i></i><b>24</b></div>
    <div class="bar"><span>Sun</span><i></i><b>18</b></div></div>`,
  },
  data: {
    title: "Clean up a CSV or convert a PDF",
    proof: "See the before and after",
    brief: "Drop the extra notebook row. Leave both mug prices for me to check.",
    name: "Supplier catalog",
    tier: 1,
    preview: `<table><caption>8 rows in · 7 returned</caption>
    <thead><tr><th>SKU</th><th>Item</th><th>What changed</th></tr></thead>
    <tbody><tr><td>BK-40</td><td>Notebook</td><td>Removed 1 repeat</td></tr>
    <tr><td>00107</td><td>Mug</td><td>Kept $18 and $16</td></tr>
    <tr><td>PN-04</td><td>Pencil</td><td>Flagged blank price</td></tr></tbody>
    </table><p class="log">In the downloadable CSV, the Check column flags all three rows that need a price decision.</p>
    ${sampleFiles}`,
  },
  copy: {
    title: "Product descriptions for your online shop",
    proof: "See the listing and fact check",
    brief: "Write a warm, short listing based on these facts. A 12 oz ceramic mug, matte blue, hand wash only.",
    name: "Blue ceramic mug",
    tier: 0,
    preview: `<div class="listing"><svg viewBox="0 0 150 128" width="140" height="119" aria-hidden="true">
    <ellipse cx="77" cy="112" rx="70" ry="8" fill="#c8b37a"/>
    <path d="M96 34q47-23 45 12T99 80" fill="none" stroke="#235274" stroke-width="13"/>
    <path d="M12 24q2 73 15 82 32 13 64 0 13-8 15-82" fill="#41799b"/>
    <path d="M16 24q0 59 14 78 14 8 30 6Q35 85 42 27" fill="#5a95b9"/>
    <ellipse cx="59" cy="23" rx="47" ry="12" fill="#7caaca"/><ellipse cx="59" cy="23" rx="42" ry="8" fill="#173c54"/></svg>
    <p>Settle into the morning with a mug in soft matte blue. This 12 oz ceramic cup holds your first coffee or an afternoon tea. Hand wash only.</p></div>`,
  },
};
const written = [];
const list = lines => `<ul>${lines.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
const steps = `<ol class="steps">
  <li><h3>Choose a package</h3><p>Pay once through Stripe. You’ll see the full price, delivery time and revision count here first.</p></li>
  <li><h3>Email your files</h3><p>After checkout, open the email draft to keep the order code in the subject. Send one email from your checkout address.</p></li>
  <li><h3>Review your work</h3><p>We email the finished files. Reply to that email for an included revision. For a new batch, choose a new package.</p></li>
</ol>`;
const rules = `<p class="small conditions">Delivery starts when we have your files and instructions. We use AI and automated checks. A person reviews work that fails those checks. If we can’t deliver, you get a full refund. <a href="/terms.html#express">Express terms</a></p>`;
const questions = `<section class="band split" id="faq"><h2>Common questions</h2><div>${FAQ.map(([q,a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div></section>`;
function requirements(service='file') {
  const subject = `Express · ${service} scope`;
  return `<p class="small warning" id="file-limits" tabindex="-1"><strong>One order email can hold up to 20 attachments.</strong> Your package may cover fewer files. Aim for 14 MB or less in total. Email encoding counts toward the 20 MiB message limit.<br>
    <a href="mailto:hello@okiedoke.design?subject=${encodeURIComponent(subject)}">Ask about more or larger files before paying</a>. Send only the file count, types and total size. Leave out attachments.<br>
    Using webmail? Email <strong>hello@okiedoke.design</strong> with the subject <strong>${esc(subject)}</strong>.<br>
    Use only material you can share. No schoolwork, health records, ID numbers, bank or card details, passwords or other sensitive data.</p>`;
}
const nav = `<a class="skip" href="#main">Skip to content</a>
<header class="mast wrap"><a class="mark" href="/"><img src="/logo.svg" width="40" height="40" alt="">Okiedoke</a>
<nav class="menu" aria-label="Main"><a href="/express/">Express</a><a href="#faq">Questions</a><a class="button ink" href="#packages">See prices</a></nav></header>`;
const cardAlt = {
  express: "A desk with a spreadsheet, chart and coffee. Okiedoke Express handles sheets, slides, cleanup and product copy.",
  data: "Sample catalog cleanup. One repeat removed from eight rows, seven rows returned and three flagged for review.",
  excel: "Example spreadsheet with mug, bowl and vase sales totaling $536.",
  slides: "Example presentation comparing 24 pieces sold on Saturday with 18 on Sunday.",
  copy: "A blue 12 oz mug marked hand wash only. See how product notes become a listing.",
};
const shareCard = id => {
  const asset = `assets/share-${id}.jpg`;
  if (!cardAlt[id] || !fs.existsSync(path.join(root, asset))) throw new Error(`Missing share card for ${id}`);
  return `<meta property="og:image" content="${BASE}/${asset}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(cardAlt[id])}">
<meta name="twitter:card" content="summary_large_image">`;
};
const frame = (title,desc,url,ld,card,content,extra = "") => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Okiedoke">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${shareCard(card)}
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<link rel="preload" href="/assets/figtree.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fraunces.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/studio.css">
<link rel="stylesheet" href="/assets/express.css">
<script defer src="/assets/express.js?v=mail1"></script>
</head>
<body>
${nav}
<main id="main">
${content}
${questions}
</main>
<footer class="foot"><a class="mark" href="/"><img src="/logo.svg" width="40" height="40" alt="">Okiedoke</a><span>Okiedoke Studios · New Jersey, USA</span>
<nav class="links" aria-label="Footer"><a href="/express/">Express</a><a href="/terms.html">Terms</a><a href="/privacy.html">Privacy</a><a href="mailto:hello@okiedoke.design">hello@okiedoke.design</a></nav></footer>
${extra}</body>
</html>
`;
const catalogCheck = `<p class="check-promo"><a class="textlink" href="/express/catalog-checker/">Try the free product CSV checker <span aria-hidden="true">→</span></a><span>Spot repeated SKUs and conflicting prices in your browser. Your file stays on your device.</span></p>`;
const catalogTools = `<p class="check-promo"><span>Free CSV tools · Files stay in your browser</span><a class="textlink" href="/express/catalog-checker/">Check one file for duplicates <span aria-hidden="true">→</span></a><a class="textlink" href="/express/catalog-checker/compare/">Compare two price lists by SKU <span aria-hidden="true">→</span></a></p>`;
const batchScope = [
  "Conversion only. PDFs need selectable text. Choose Standard for duplicate removal.",
  "One file, one sheet. You confirm the repeats and prices. We return Excel or CSV with a change log.",
  "Includes cleanup, a summary and a change log. Give each file a different name and tell us which values to keep."
];
function batchInfo(index) {
  return `<div class="batch-info">
        <p>${esc(batchScope[index])}</p>${index === 2 ? '\n        <a class="textlink" href="/guides/merge-price-lists/">See a two-file Excel merge →</a>' : ''}
        <details><summary>${index === 1 ? 'Sample and file requirements' : 'File requirements'}</summary>
          ${index === 1 ? '<p>In our Standard example, we removed one confirmed repeat from eight rows. We flagged three of the seven remaining rows for price review.</p>' + sampleFiles : ''}<p>Use Excel, CSV or a PDF with selectable text. We use AI and automated quality checks. <a href="/terms.html#express">Express terms</a></p>
          <a class="textlink" href="#prepare">See what to send ↓</a>
        </details>
        <p class="small"><a href="#file-limits">Check email limits before paying</a>. Aim for 14 MB or less in attachments. No sensitive data. Delivery starts once we have your files and instructions.</p>
      </div>`;
}
function packages(svc, detailed=false) {
  return svc.pk.map(([name, price, days, items], i) => {
    const key = `${svc.id}-${tiers[i]}`;
    const link = LINKS[key];
    const scope = svc.id === "data"
      ? (detailed ? batchInfo(i) : `<p class="batch-info">${esc(batchScope[i])}${i === 2 ? ' <a class="textlink" href="/guides/merge-price-lists/">See an Excel merge →</a>' : ''}</p>`)
      : "";
    if (!link || new URL(link).origin !== "https://buy.stripe.com") throw new Error(`Invalid checkout for ${key}`);
    return `<article class="card" id="${key}">
      <h3>${esc(name)}</h3>
      <p class="price">$${price} <span>USD · ${esc(days)}</span></p>
      ${list(items)}${scope ? '\n      '+scope : ''}
      <a class="btn order" href="${esc(link)}" aria-label="Order ${esc(name)}, ${esc(PAGES[svc.id].short)}, $${price} USD on Stripe">Order ${esc(name)}</a>
    </article>`;
  }).join("\n");
}
function finder(svc) {
  return `<section class="band split picker" data-type="${svc.id}" id="match" hidden>
    <div><h2>Which package fits?</h2><p>Choose what you need. Your answers stay in this tab. Check the full details below before paying.</p></div>
    <div class="criteria">
      <label>What should we do?<select class="task"></select></label>
      <label class="unit" hidden>Count by<select><option>Rows</option><option>PDF pages with selectable text</option><option>Scanned PDF</option></select></label>
      <label class="number"><span class="what"></span><input type="number" min="1" value="1" step="1" inputmode="numeric" class="size" aria-describedby="recommendation"></label>
      <p id="recommendation" role="status"></p>
      <a class="textlink" id="view" href="#packages">Compare packages</a>
    </div>
  </section>`;
}
function sample(svc) {
  const d = samples[svc.id];
  return `<figure class="example ${svc.id}"><div class="sheet">
    <p class="label">Fictional example · ${esc(svc.pk[d.tier][0])}</p>
    <p class="brief">“${esc(d.brief)}”</p>
    <div class="art"><p class="sampletitle">${esc(d.name)}</p>${d.preview}</div>
    <div class="sample-files"><a class="textlink" href="sample.pdf" type="application/pdf" target="_blank" rel="noopener noreferrer">${esc(d.proof)} (PDF) <span aria-hidden="true">↗</span></a></div>
  </div></figure>`;
}
function prompt(svc,p) {
  return `<div class="briefing">
    <h3>What to send</h3>${list(p.send)}
    <button class="textlink download" data-service="${svc.id}" type="button" hidden>Save a blank brief (.txt)</button>
    <p class="small">Save a copy for your next batch. Keep your original files, as we delete ours 30 to 32 days after final delivery.</p>
  </div>`;
}
for (const svc of CATALOG) {
  const p = PAGES[svc.id];
  if (!p) throw new Error(`No page copy for service ${svc.id}`);
  const url = `${BASE}/express/${p.slug}/`;
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Service", name: p.title.replace(/ at a fixed price$/, ""), url, description: p.description,
        provider: { "@type": "Organization", name: "Okiedoke", url: `${BASE}/` },
        offers: svc.pk.map(([name, price]) => ({ "@type": "Offer", name, price: String(price), priceCurrency: "USD", url })) },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Okiedoke", item: `${BASE}/` },
        { "@type": "ListItem", position: 2, name: "Express", item: `${BASE}/express/` },
        { "@type": "ListItem", position: 3, name: p.short, item: url } ] },
    ],
  };
  const others = CATALOG.filter(s => s.id !== svc.id).map(s => `<a href="../${PAGES[s.id].slug}/">${esc(PAGES[s.id].short)}</a>`).join("");
  const html = frame(p.title+" | Okiedoke Express", p.description, url, ld, svc.id, `<section class="banner service">
  <div class="banner-copy">
    <p class="label"><a href="/express/">Express</a> / ${esc(p.short)}</p>
    <h1>${esc(samples[svc.id].title)}</h1>
    <p>${esc(p.intro)}</p>
    <div class="actions"><a class="button" href="#packages">${svc.id==='data'?'Compare packages':'From $'+svc.pk[0][1]+' USD'} <span class="arrow" aria-hidden="true">↓</span></a><a class="textlink match" href="#match" hidden>Find my package</a></div>
    <p class="small">From ${esc(svc.pk[0][2])} after we receive your files and instructions. At least one revision included.</p>
  </div>
  ${sample(svc)}
</section>
${svc.id === 'data' ? catalogTools+'\n' : svc.id === 'copy' ? catalogCheck+'\n' : ''}${finder(svc)}
<section class="band tinted" id="packages">
  <div class="section-top"><h2>Packages</h2><p>One payment through Stripe. The clock starts when we have your files and instructions.</p></div>
  ${requirements(svc.id)}
  <div class="pk">${packages(svc,true)}</div>
  ${rules}
</section>
<section class="band split prepare"${svc.id==='data'?' id="prepare"':''}>
  <div><h2>Before you order</h2><p>You can prepare the brief now. Email your materials only after checkout using your order code.</p>
  ${prompt(svc,p)}</div>
  <div><h3>What we can do</h3>${list(p.asks)}<h3>What you get</h3>${list(p.gets)}</div>
</section>
<section class="band dark"><h2>How it works</h2>${steps}</section>
<nav class="links wrap other" aria-label="Other Express services"><strong>Other services</strong>${others}</nav>`);
  const out = path.join(root, "express", p.slug, "index.html");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  written.push(url);
}

// Keep the editable store constants intact. Also write out every package for
// visitors with scripts disabled and for direct links to individual services.
const sourceStart = store.indexOf("const LINKS = {");
const sourceEnd = store.indexOf("];", store.indexOf("const CATALOG = [")) + 2;
if (sourceStart < 0 || sourceEnd <= sourceStart || CATALOG.length !== 4) throw new Error("Store source is incomplete");
const raw = store.slice(sourceStart, sourceEnd);
const services = ["copy","data","excel","slides"].map(id => CATALOG.find(s => s.id === id));
const directory = services.map(s => {
  const p = PAGES[s.id];
  const cleanup = s.id === "data";
  const summary = cleanup
    ? `${s.blurb} from $${dataPrices[0]}. Remove confirmed duplicates from $${dataPrices[1]}.`
    : s.blurb;
  const label = cleanup ? "Compare" : `From $${s.pk[0][1]}`;
  return `<a class="rowlink" href="/express/${p.slug}/"><h3>${esc(p.short)}</h3><p>${esc(summary)}</p><span>${esc(label)} <span class="arrow" aria-hidden="true">↗</span></span></a>`;
}).join("\n");
const catalog = services.map(s => {
  const p = PAGES[s.id];
  return `<section class="svc" id="${s.id}" aria-label="${esc(p.short)}">
    <div class="section-top"><h3>${esc(s.name)}</h3><a class="textlink" href="/express/${p.slug}/">See example and check fit <span class="arrow" aria-hidden="true">→</span></a></div>
    <div class="pk">${packages(s)}</div>
  </section>`;
}).join("\n");
const ld = {
  "@context":"https://schema.org", "@type":"ItemList", name:"Okiedoke Express services",
  itemListElement:services.map((s,i) => ({"@type":"ListItem", position:i+1, name:s.name, url:BASE+"/express/"+PAGES[s.id].slug+"/"})),
};
const index = frame("Okiedoke Express | Spreadsheets, slides, clean data and product copy",
  "See samples, check your project size and pick a fixed-price package from $25 USD. Get your files by email in 2 to 5 days after we have everything we need.",
  BASE+"/express/", ld, "express", `<section class="banner">
  <div class="banner-copy">
    <p class="label">Okiedoke Express</p>
    <h1>Get that file off your to-do list</h1>
    <p>Send your product notes, messy spreadsheet or unfinished slides. We’ll email the finished work in 2 to 5 days once we have your files and instructions.</p>
    <div class="actions"><a class="button" href="#examples">See work samples <span aria-hidden="true">↓</span></a><a class="textlink" href="#packages">All 12 packages</a></div>
    <p class="small">From $25 USD · Fixed price · At least one revision</p>
  </div>
  <figure class="hero-art"><img src="/assets/desk.svg" width="780" height="620" fetchpriority="high" alt="A blue mug, pencil and printed charts on the studio desk."></figure>
</section>
${catalogTools}
<section class="band directory" id="examples">
  <div class="section-top"><h2>What are you working on?</h2><p>Choose a service for a sample, a package finder and a brief you can reuse.</p></div>
  ${directory}
</section>
<section class="band dark"><h2>How it works</h2>${steps}</section>
<section class="band tinted" id="packages">
  <div class="section-top"><h2>All packages</h2><p>One payment through Stripe. Times start when we have your files and instructions.</p></div>
  <nav class="links svcnav" aria-label="Jump to service">${services.map(s => `<a href="#${s.id}">${esc(PAGES[s.id].short)}</a>`).join("")}</nav>
  ${requirements()}
  ${rules}
  <div id="catalog">${catalog}</div>
  <a class="textlink" href="#examples">Back to samples ↑</a>
</section>`, `<script>
// Update these constants and run node tools/express-pages.mjs to refresh the store.
${raw}
</script>
`);
fs.writeFileSync(path.join(root, "express/index.html"),index);

const pages = [`${BASE}/`, `${BASE}/express/`, ...written, `${BASE}/express/catalog-checker/`, `${BASE}/express/catalog-checker/compare/`, `${BASE}/guides/merge-price-lists/`, `${BASE}/lead-catcher/`, `${BASE}/terms.html`, `${BASE}/privacy.html`];
const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
for (const url of pages) {
  if (!sitemap.includes(`<loc>${url}</loc>`)) throw new Error(`Add ${url} to the shared sitemap`);
}
console.log(`Wrote the store and ${written.length} service pages. Verified ${pages.length} sitemap entries.`);
