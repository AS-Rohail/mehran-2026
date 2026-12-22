import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const siteUrl = 'https://the-debating-club-uaf.vercel.app';
const requiredPages = ['home', 'about', 'president', 'cabinet', 'events', 'gallery', 'alumni', 'contact'];
const pages = JSON.parse(fs.readFileSync(path.join(root, 'seo-pages.json'), 'utf8'));

for (const id of requiredPages) {
  const page = pages[id];
  if (!page || !page.path || !page.title || !page.description) {
    throw new Error(`SEO metadata is incomplete for page "${id}".`);
  }
  if (page.path !== '/' && !/^\/[a-z0-9-]+$/.test(page.path)) {
    throw new Error(`Invalid public path for page "${id}": ${page.path}`);
  }
}
if (Object.keys(pages).length !== requiredPages.length) {
  throw new Error('seo-pages.json must define exactly the eight public pages.');
}

if (fs.existsSync(output)) {
  const outputStats = fs.lstatSync(output);
  if (!outputStats.isDirectory() || outputStats.isSymbolicLink()) {
    throw new Error('Refusing to replace dist because it is not a normal build-output directory.');
  }
  fs.rmSync(output, { recursive: true, force: true });
}
fs.mkdirSync(output, { recursive: true });

function copyFile(relativePath) {
  const source = path.join(root, relativePath);
  if (!fs.existsSync(source)) throw new Error(`Required build file is missing: ${relativePath}`);
  const destination = path.join(output, relativePath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  })[character]);
}

function divPageMarkup(source, id) {
  const opening = `<div class="page" id="page-${id}">`;
  const start = source.indexOf(opening);
  if (start < 0) throw new Error(`Could not find source wrapper for page "${id}".`);
  const tags = /<\/?div\b[^>]*>/gi;
  tags.lastIndex = start;
  let depth = 0;
  let match;
  while ((match = tags.exec(source))) {
    if (/^<\/div/i.test(match[0])) depth -= 1;
    else if (!/\/\s*>$/.test(match[0])) depth += 1;
    if (depth === 0) return source.slice(start, tags.lastIndex);
  }
  throw new Error(`Could not find the closing wrapper for page "${id}".`);
}

function setMetadata(source, page) {
  const json = JSON.stringify(pages).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const canonical = `${siteUrl}${page.path === '/' ? '/' : page.path}`;
  const jsonLd = structuredData(page);
  const replacements = [
    [/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`, 'title'],
    [/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeHtml(page.description)}">`, 'description'],
    [/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeHtml(page.title)}">`, 'Open Graph title'],
    [/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeHtml(page.description)}">`, 'Open Graph description'],
    [/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${canonical}">`, 'Open Graph URL'],
    [/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeHtml(page.title)}">`, 'Twitter title'],
    [/<meta name="twitter:description" content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeHtml(page.description)}">`, 'Twitter description'],
    [/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${canonical}">`, 'canonical URL'],
    [/<script id="seoPageMetadata" type="application\/json">[\s\S]*?<\/script>/i, `<script id="seoPageMetadata" type="application/json">${json}</script>`, 'page metadata'],
    [/<script id="seoStructuredData" type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script id="seoStructuredData" type="application/ld+json">${jsonLd}</script>`, 'structured data']
  ];
  for (const [pattern, replacement, label] of replacements) {
    if (!pattern.test(source)) throw new Error(`Could not update ${label} in generated page.`);
    source = source.replace(pattern, replacement);
  }
  return source;
}

function structuredData(page) {
  const canonical = `${siteUrl}${page.path === '/' ? '/' : page.path}`;
  return JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: 'The Debating Club',
      alternateName: ['The Debating Club UAF', 'UAF Debating Society'],
      url: `${siteUrl}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/images/logos/logo-debating-club.png`
      },
      description: 'The student debating club at the University of Agriculture Faisalabad, supporting debate, declamation and public speaking.',
      areaServed: 'Faisalabad, Punjab, Pakistan',
      knowsAbout: ['Debate', 'Public speaking', 'Declamation', 'Critical thinking'],
      sameAs: ['https://www.instagram.com/thedebatingclub_uaf/']
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      name: 'The Debating Club UAF',
      url: `${siteUrl}/`,
      inLanguage: 'en-PK',
      publisher: { '@id': `${siteUrl}/#organization` }
    },
    {
      '@type': 'WebPage',
      '@id': `${canonical}#webpage`,
      name: page.title,
      description: page.description,
      url: canonical,
      isPartOf: { '@id': `${siteUrl}/#website` },
      about: { '@id': `${siteUrl}/#organization` },
      inLanguage: 'en-PK'
    }
  ]
  }).replace(/</g, '\\u003c');
}

const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const mainPattern = /<main\b[^>]*>[\s\S]*?<\/main>/i;
if (!mainPattern.test(source)) throw new Error('Could not find the public main element in index.html.');

for (const id of requiredPages) {
  const page = pages[id];
  let mainMarkup;
  if (id === 'home') {
    mainMarkup = source.match(mainPattern)[0].replace(
      '<div class="page" id="page-home">',
      '<div class="page active" id="page-home">'
    );
  } else {
    let markup = divPageMarkup(source, id).replace('class="page"', 'class="page active"');
    const headingPattern = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/i;
    if (!headingPattern.test(markup)) throw new Error(`Could not find a primary heading for page "${id}".`);
    markup = markup.replace(headingPattern, '<h1 class="seo-route-heading"$1>$2</h1>');
    mainMarkup = `<main>\n${markup}\n</main>`;
  }
  let html = source.replace(mainPattern, mainMarkup);
  html = setMetadata(html, page);
  const filename = id === 'home' ? 'index.html' : `${page.path.slice(1)}.html`;
  fs.writeFileSync(path.join(output, filename), html, 'utf8');
}

for (const relativePath of ['style.css', 'script.js', 'public-content.js', 'admin/admin.html', 'admin/admin.css', 'admin/admin.js', 'admin/firebase-config.js']) {
  copyFile(relativePath);
}
fs.cpSync(path.join(root, 'images'), path.join(output, 'images'), { recursive: true });
for (const filename of fs.readdirSync(root)) {
  if (/^image\d+\.jpe?g$/i.test(filename)) copyFile(filename);
}

const sitemapEntries = requiredPages.map(id => `  <url><loc>${siteUrl}${pages[id].path === '/' ? '/' : pages[id].path}</loc></url>`).join('\n');
fs.writeFileSync(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`, 'utf8');
fs.writeFileSync(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`, 'utf8');

console.log(`Built ${requiredPages.length} SEO-ready public pages in dist/.`);
