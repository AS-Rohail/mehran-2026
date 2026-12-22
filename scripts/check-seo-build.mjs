import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const siteUrl = 'https://the-debating-club-uaf.vercel.app';
const pages = JSON.parse(fs.readFileSync(path.join(root, 'seo-pages.json'), 'utf8'));
const errors = [];
const pass = message => console.log(`PASS  ${message}`);
const fail = message => errors.push(message);
const expectedRoutes = Object.entries(pages);

function read(relativePath) {
  const file = path.join(output, relativePath);
  if (!fs.existsSync(file)) throw new Error(`Missing build output: ${relativePath}`);
  return fs.readFileSync(file, 'utf8');
}

function content(html, expression, label) {
  const match = html.match(expression);
  if (!match) throw new Error(`Missing ${label}`);
  return match[1];
}

if (!fs.existsSync(output)) {
  console.error('Build output is missing; run npm run build first.');
  process.exit(1);
}

const titles = new Set();
const descriptions = new Set();
const routes = new Set(expectedRoutes.map(([, page]) => page.path));
const expectedLogos = [
  ['logo-uaf.png', 398, 440],
  ['logo-sto.png', 451, 302],
  ['logo-debating-club.png', 640, 475],
  ['favicon-32.png', 32, 32],
  ['favicon-512.png', 512, 512],
  ['apple-touch-icon.png', 180, 180],
  ['og-image.png', 1200, 630]
];

for (const [name, width, height] of expectedLogos) {
  const file = path.join(output, 'images', 'logos', name);
  if (!fs.existsSync(file)) {
    fail(`dist/images/logos is missing ${name}`);
    continue;
  }
  const png = fs.readFileSync(file);
  if (png.length < 24 || !png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      png.toString('ascii', 12, 16) !== 'IHDR' || png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) {
    fail(`${name} in dist has an invalid PNG header or incorrect dimensions`);
  }
}

for (const [id, page] of expectedRoutes) {
  try {
    const filename = id === 'home' ? 'index.html' : `${page.path.slice(1)}.html`;
    const html = read(filename);
    const title = content(html, /<title>([\s\S]*?)<\/title>/i, 'title');
    const description = content(html, /<meta name="description" content="([^"]*)"/i, 'description');
    const canonical = content(html, /<link rel="canonical" href="([^"]*)"/i, 'canonical URL');
    const ogUrl = content(html, /<meta property="og:url" content="([^"]*)"/i, 'Open Graph URL');
    const robots = content(html, /<meta name="robots" content="([^"]*)"/i, 'robots directive');
    const expectedUrl = `${siteUrl}${page.path === '/' ? '/' : page.path}`;
    if (title !== page.title || titles.has(title)) fail(`${id} has a missing, incorrect, or duplicate title`);
    if (description !== page.description || descriptions.has(description)) fail(`${id} has a missing, incorrect, or duplicate description`);
    if (canonical !== expectedUrl || ogUrl !== expectedUrl) fail(`${id} canonical/Open Graph URL does not match ${expectedUrl}`);
    if (!robots.includes('index') || !robots.includes('follow')) fail(`${id} is not indexable`);
    if (!/<meta name="twitter:card" content="summary_large_image"/i.test(html)) fail(`${id} is missing the large Twitter card`);
    if (!/<meta name="twitter:image" content="https:\/\/the-debating-club-uaf\.vercel\.app\/images\/logos\/og-image\.png"/i.test(html)) fail(`${id} is missing its Twitter image`);
    if (!/<meta property="og:image" content="https:\/\/the-debating-club-uaf\.vercel\.app\/images\/logos\/og-image\.png"/i.test(html)) fail(`${id} is missing its Open Graph image`);
    if (!/<meta property="og:image:width" content="1200"/i.test(html) || !/<meta property="og:image:height" content="630"/i.test(html)) fail(`${id} has incorrect Open Graph image dimensions`);
    if (!/<link rel="icon" type="image\/png" sizes="32x32" href="images\/logos\/favicon-32\.png"/i.test(html) ||
        !/<link rel="icon" type="image\/png" sizes="512x512" href="images\/logos\/favicon-512\.png"/i.test(html) ||
        !/<link rel="apple-touch-icon" sizes="180x180" href="images\/logos\/apple-touch-icon\.png"/i.test(html)) fail(`${id} is missing a required favicon or Apple touch icon link`);
    if ([...html.matchAll(/<h1\b/gi)].length !== 1) fail(`${id} must have exactly one primary H1 heading`);
    if (!html.includes(`id="page-${id}"`) || !html.includes(`class="page active" id="page-${id}"`)) fail(`${id} does not render its own active section`);
    const pageWrappers = [...html.matchAll(/<div class="page(?: active)?" id="page-/g)];
    const activeWrappers = [...html.matchAll(/<div class="page active" id="page-/g)];
    if (activeWrappers.length !== 1) fail(`${id} must render exactly one active page section`);
    if (id !== 'home' && pageWrappers.length !== 1) fail(`${id} includes unrelated page sections`);
    if (id === 'home' && pageWrappers.length !== expectedRoutes.length) fail('home must retain all legacy hash sections');
    for (const image of html.matchAll(/<img\b([^>]*)>/gi)) {
      if (!/\balt\s*=\s*["'][^"']*["']/i.test(image[1])) fail(`${id} contains an image without alt text`);
    }
    const jsonLd = content(html, /<script id="seoStructuredData" type="application\/ld\+json">([\s\S]*?)<\/script>/i, 'JSON-LD');
    const structuredData = JSON.parse(jsonLd);
    const types = structuredData['@graph'].map(item => item['@type']);
    if (!types.includes('Organization') || !types.includes('WebSite') || !types.includes('WebPage')) fail(`${id} JSON-LD must include Organization, WebSite and WebPage`);
    const organization = structuredData['@graph'].find(item => item['@type'] === 'Organization');
    if (organization?.logo?.url !== `${siteUrl}/images/logos/logo-debating-club.png`) fail(`${id} Organization schema has the wrong logo`);
    titles.add(title);
    descriptions.add(description);
    pass(`Metadata, canonical, headings and structured data: ${id}`);

    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const value = match[1];
      if (/^(?:https?:|mailto:|tel:|data:|blob:|javascript:|\/\/)/i.test(value) || value.startsWith('#') || value === '/') continue;
      const route = value.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
      if (routes.has(route)) continue;
      const asset = path.join(output, value.replace(/^\/+/, '').split(/[?#]/, 1)[0]);
      if (!fs.existsSync(asset)) fail(`${id} has a broken local link or asset: ${value}`);
    }
  } catch (error) {
    fail(`${id} validation error: ${error.message}`);
  }
}

try {
  const sitemap = read('sitemap.xml');
  if (!sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>') || !/<urlset\b[^>]*>[\s\S]*<\/urlset>/.test(sitemap)) fail('sitemap.xml is not a valid sitemap document');
  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const expectedUrls = expectedRoutes.map(([, page]) => `${siteUrl}${page.path === '/' ? '/' : page.path}`);
  if (sitemapUrls.length !== expectedUrls.length || expectedUrls.some(url => !sitemapUrls.includes(url))) fail('sitemap.xml does not list exactly the eight canonical public URLs');
  else pass('sitemap.xml contains all eight canonical public URLs');

  const robots = read('robots.txt');
  if (!robots.includes('User-agent: *') || !robots.includes('Allow: /') || !robots.includes(`Sitemap: ${siteUrl}/sitemap.xml`)) fail('robots.txt is missing crawl access or sitemap location');
  else pass('robots.txt allows public crawling and points to sitemap.xml');
} catch (error) {
  fail(error.message);
}

const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const adminHeaders = vercel.headers.filter(rule => rule.source === '/admin' || rule.source === '/admin/(.*)');
if (!adminHeaders.length || adminHeaders.some(rule => !rule.headers.some(header => header.key === 'X-Robots-Tag' && header.value.includes('noindex')))) {
  fail('Vercel admin routes are not configured with an X-Robots-Tag noindex header');
} else {
  pass('Admin/dashboard responses have an X-Robots-Tag noindex header');
}

if (errors.length) {
  console.error(`\n${errors.length} SEO check(s) failed:`);
  for (const error of errors) console.error(`FAIL  ${error}`);
  process.exitCode = 1;
} else {
  console.log('\nAll generated SEO pages passed validation.');
}
