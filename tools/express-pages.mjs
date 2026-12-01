// Builds one static page per Okiedoke Express service, plus sitemap.xml.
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
    h1: "Excel and Google Sheets help, at a fixed price.",
    intro: "Broken formulas, a tracker you keep meaning to build, or a dashboard your team will actually open. Send your file and tell us what it should do. You get a working workbook back by email.",
    asks: ["Fix wrong totals, #REF! or #N/A errors", "Lookups and summaries with XLOOKUP, SUMIFS and COUNTIFS", "Budget, sales, inventory or project trackers", "Dashboards with charts and dropdowns", "Apps Script or VBA to automate a repetitive task (Full workbook)"],
    gets: ["Formulas instead of typed-in numbers, so the workbook keeps working when your data changes", "Your original data kept unchanged on its own sheet", "Bold, frozen headers and proper money, date and percentage formats", "Full workbook: the automation as a separate script file with install notes, and a one-page how-to guide. We never hide macros inside the workbook."],
    send: ["Your file (.xlsx or .csv; for a Google Sheet, download it as .xlsx)", "What it should do, in a few sentences", "An example of the result you expect, if you have one"],
  },
  slides: {
    slug: "presentations",
    short: "Presentations",
    title: "PowerPoint and Google Slides presentation design at a fixed price",
    description: "Clean, consistent PowerPoint decks built from your notes, document or old slides, at fixed prices from $40. Opens in Google Slides too. Pay online, send your content, get the deck by email.",
    h1: "Presentation design, at a fixed price.",
    intro: "Send your notes, a document or an old deck. You get back a clean, consistent PowerPoint file that also opens in Google Slides.",
    asks: ["Pitch and sales decks", "Reports and investor updates", "Training and workshop slides", "Tidying up an existing deck that has grown messy"],
    gets: ["A 16:9 PowerPoint file, one clear point per slide", "Your colors, fonts and logo if you send them, or a clean neutral style if not", "Business deck and Full presentation: charts built from your numbers that stay editable, and a matching template for new slides", "Full presentation: speaker notes for every slide"],
    send: ["Your content: notes, a document or your current slides", "The numbers behind any charts", "Your logo, brand colors and any images you want used. We only use images you provide."],
  },
  data: {
    slug: "data-cleanup",
    short: "Data cleanup",
    title: "Data cleanup and PDF to Excel conversion at a fixed price",
    description: "PDF tables converted to Excel or CSV from $25, with a log of every change. Larger packages also remove duplicates, make formatting consistent and merge files. Pay online, send your files, get them back by email.",
    h1: "Data cleanup and PDF to Excel, at a fixed price.",
    intro: "PDF tables turned into Excel, and on larger packages, duplicate rows removed and names and dates made consistent. You get a clean file and a list of every change we made.",
    asks: ["PDF tables to Excel or CSV", "Removing duplicate rows (Standard and Premium)", "One date format, consistent capitalization, trimmed spaces (Standard and Premium)", "Splitting or merging columns", "Merging several files into one (Premium)"],
    gets: ["A clean .xlsx file, or .csv if you prefer", "A list of each change and how many rows it affected: a Changes sheet, or Changes.txt with CSV", "A Check column flagging rows worth a second look. We never invent or fill in missing data.", "Premium: a summary sheet with row counts before and after"],
    send: ["Your files (.xlsx, .csv or .pdf). PDFs need selectable text; scanned images can't be converted.", "What clean means for you, such as the date format and which column identifies a duplicate", "Excel or CSV for the result"],
  },
  copy: {
    slug: "product-descriptions",
    short: "Product descriptions",
    title: "Product descriptions for Shopify, Amazon and Etsy at a fixed price",
    description: "Distinct, accurate product descriptions in your brand voice, from $25 for 5 products. Larger packages add SEO titles, bullets, tags and a Shopify import file. Pay online, send your product details, get them by email.",
    h1: "Product descriptions for Shopify, Amazon and Etsy, at a fixed price.",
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

const CSS = `:root{--ink:#03110e;--cream:#f8f2e8;--paper:#fffaf2;--coral:#b5462f;--on-coral:#fff;--teal:#247964;--muted:#58655f;--line:#e2d8c8;
--display:"Fraunces",Georgia,serif;--body:"Figtree",system-ui,sans-serif}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--ink:#eef2ef;--cream:#0d1412;--paper:#152019;--muted:#9aa8a2;--line:#24332d;--coral:#e07a5f;--on-coral:#03110e;--teal:#5fb89f}}
*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:17px/1.6 var(--body)}
a{color:inherit}.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:22px 0;flex-wrap:wrap}
header a{display:inline-flex;gap:8px;align-items:center;text-decoration:none;font-weight:600}header img{width:28px}
.crumb{font-size:15px;color:var(--muted)}.crumb a{color:inherit}
h1,h2,h3{font-family:var(--display);font-weight:600;letter-spacing:-.02em;line-height:1.08;margin:0}
.hero{padding:34px 0 20px}.hero h1{font-size:clamp(34px,5.6vw,56px);max-width:20ch}
.hero p{color:var(--muted);max-width:62ch;font-size:19px;margin:18px 0 0}
h2{font-size:clamp(26px,3.4vw,34px);margin:0 0 14px}
section{margin:52px 0}
.pk{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px;display:flex;flex-direction:column}
.card h3{font-size:20px}.price{font-family:var(--display);font-size:32px;margin:8px 0}.price small{font:500 14px var(--body);color:var(--muted)}
.card ul{padding-left:18px;margin:6px 0 16px;color:var(--muted);flex:1}
.btn{display:block;text-align:center;background:var(--coral);color:var(--on-coral);text-decoration:none;font-weight:600;padding:12px;border-radius:10px}
.clock{color:var(--muted);font-size:15px;margin:14px 0 0}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.box{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px}
.box h2{font-size:22px;margin-bottom:10px}.box ul{margin:0;padding-left:18px}.box li{margin:6px 0}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.step{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:18px}.step b{color:var(--coral)}
details{border-top:1px solid var(--line);padding:14px 0}details:last-child{border-bottom:1px solid var(--line)}
summary{cursor:pointer;font-weight:600}details p{color:var(--muted);margin:8px 0 0;max-width:70ch}
.more{display:flex;gap:12px;flex-wrap:wrap;list-style:none;padding:0;margin:0}
.more a{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:8px 16px;text-decoration:none;background:var(--paper)}
.more a:hover{border-color:var(--coral)}
:focus-visible{outline:3px solid var(--teal);outline-offset:2px;border-radius:6px}
footer{padding:30px 0 50px;color:var(--muted);font-size:15px}
@media (max-width:860px){.pk,.steps,.cols{grid-template-columns:1fr}}`;

const BASE = "https://okiedoke.design";
const written = [];

for (const svc of CATALOG) {
  const p = PAGES[svc.id];
  if (!p) throw new Error(`No page copy for service ${svc.id}`);
  const url = `${BASE}/express/${p.slug}/`;
  const cards = svc.pk.map(([name, price, days, items], i) => {
    const link = LINKS[`${svc.id}-${tiers[i]}`];
    if (!link) throw new Error(`Missing Stripe link for ${svc.id}-${tiers[i]}`);
    return `<div class="card"><h3>${esc(name)}</h3><div class="price">$${price} <small>delivered in ${esc(days)}</small></div><ul>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul><a class="btn" href="${esc(link)}">Order ${esc(name)}</a></div>`;
  }).join("\n");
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
  const others = CATALOG.filter(s => s.id !== svc.id).map(s => `<li><a href="../${PAGES[s.id].slug}/">${esc(PAGES[s.id].short)}</a></li>`).join("");
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)} | Okiedoke Express</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Okiedoke">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Figtree:wght@400;500;600&display=swap" rel="stylesheet">
<style>
${CSS}
</style>
</head>
<body>
<div class="wrap">
<header><a href="/"><img src="/logo.svg" alt="">Okiedoke</a><nav class="crumb" aria-label="Breadcrumb"><a href="/express/">Okiedoke Express</a> / ${esc(p.short)}</nav></header>
<main>
<section class="hero" style="margin-top:0">
<h1>${esc(p.h1)}</h1>
<p>${esc(p.intro)}</p>
</section>

<section aria-labelledby="pk">
<h2 id="pk">Packages</h2>
<div class="pk">
${cards}
</div>
<p class="clock">Delivery times start when we have your files and instructions. You pay securely by card through Stripe.</p>
</section>

<section class="cols" aria-label="Details">
<div class="box"><h2>What you can ask for</h2><ul>${p.asks.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
<div class="box"><h2>What you get</h2><ul>${p.gets.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
<div class="box"><h2>What to send us</h2><ul>${p.send.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
</section>

<section aria-labelledby="how">
<h2 id="how">How it works</h2>
<div class="steps">
<div class="step"><b>1. Pick a package.</b> Pay securely by card through Stripe.</div>
<div class="step"><b>2. Send your files.</b> After you pay, the next page gives you an email button with your order code already filled in.</div>
<div class="step"><b>3. Get your files.</b> Delivered by email within the package time, with revisions included.</div>
</div>
</section>

<section aria-labelledby="faq">
<h2 id="faq">Questions</h2>
${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
<p class="clock">Full details are in our <a href="/terms.html#express">terms</a>.</p>
</section>

<section aria-labelledby="more">
<h2 id="more">Other Express services</h2>
<ul class="more">${others}<li><a href="/express/">All packages</a></li></ul>
</section>
</main>
<footer>Okiedoke Studios, New Jersey, USA. <a href="/privacy.html">Privacy</a> and <a href="/terms.html">Terms</a>.</footer>
</div>
</body>
</html>
`;
  const out = path.join(root, "express", p.slug, "index.html");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  written.push(url);
}

const pages = [`${BASE}/`, `${BASE}/express/`, ...written, `${BASE}/terms.html`, `${BASE}/privacy.html`];
fs.writeFileSync(path.join(root, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(u => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
console.log(`Wrote ${written.length} service pages and sitemap.xml (${pages.length} URLs)`);
