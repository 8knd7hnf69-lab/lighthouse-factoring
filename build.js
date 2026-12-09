// Bouwt de website: vult de sjablonen in templates/ met de teksten uit content/
// en zet het resultaat in de map dist/. Geen extra pakketten nodig.
const fs = require('fs');
const path = require('path');

const SITE = 'https://lighthouse-factoring.com';

const read = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(read(p));

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const get = (obj, key) => key === '.' ? obj : key.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

// {{> naam}} voegt templates/partials/naam.html in (ook binnen andere partials)
function withPartials(str) {
  const re = /\{\{>\s*([\w-]+)\s*\}\}/g;
  for (let i = 0; i < 5 && re.test(str); i++) {
    str = str.replace(re, (_, name) => read(`templates/partials/${name}.html`).trimEnd());
  }
  return str;
}

function render(str, ctx, root) {
  // lijsten en voorwaarden: {{#pad}} ... {{/pad}}
  str = str.replace(/\{\{#([\w.]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, key, inner) => {
    const val = get(ctx, key) ?? get(root, key);
    if (!Array.isArray(val)) return val ? render(inner, ctx, root) : '';
    return val.map((item, i) => {
      const extra = { '@num': String(i + 1).padStart(2, '0') };
      return render(inner, typeof item === 'object' ? { ...item, ...extra } : { '.': item, ...extra }, root);
    }).join('');
  });
  // omgekeerd: {{^pad}} ... {{/pad}} toont alleen als het veld leeg is
  str = str.replace(/\{\{\^([\w.]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, key, inner) => {
    const val = get(ctx, key) ?? get(root, key);
    const empty = !val || (Array.isArray(val) && val.length === 0);
    return empty ? render(inner, ctx, root) : '';
  });
  const special = { '@year': new Date().getFullYear() };
  const lookup = (key) => {
    if (key in special) return special[key];
    if (ctx && key in ctx) return ctx[key];
    const v = get(ctx, key);
    return v !== undefined ? v : get(root, key);
  };
  str = str.replace(/\{\{\{([@\w.]+)\}\}\}/g, (_, k) => String(lookup(k) ?? ''));
  str = str.replace(/\{\{([@\w.]+)\}\}/g, (_, k) => esc(lookup(k)));
  return str;
}

const c = readJSON('content/nl.json');

fs.rmSync('dist', { recursive: true, force: true });

function write(url, html) {
  const dir = path.join('dist', url);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}

// homepage
const home = { ...c, page: { title: c.seo.title, description: c.seo.description, url: '/' } };
write('/', render(withPartials(read('templates/home.html')), home, home));

// bedankpagina (na het contactformulier, als JavaScript uit staat)
const bedankt = { ...c, page: { title: `${c.contact.bedankt_title} · Lighthouse Factoring`, description: c.seo.description, url: '/bedankt/', noindex: true } };
write('/bedankt/', render(withPartials(read('templates/bedankt.html')), bedankt, bedankt));

// obligatiepagina
const obligaties = { ...c, page: { title: c.obligaties.seo_title, description: c.obligaties.seo_description, url: '/obligaties/', noindex: true } };
write('/obligaties/', render(withPartials(read('templates/obligaties.html')), obligaties, obligaties));

// privacyverklaring
const privacy = { ...c, page: { title: `${c.privacy.title} \u00b7 Lighthouse Factoring`, description: 'Welke persoonsgegevens Lighthouse Factoring verwerkt, waarvoor, hoe lang we ze bewaren en welke rechten je hebt.', url: '/privacy/' } };
write('/privacy/', render(withPartials(read('templates/privacy.html')), privacy, privacy));

// sitemap en robots
const today = new Date().toISOString().slice(0, 10);
// De obligatiepagina staat bewust niet in de sitemap en heeft noindex:
// hij is alleen bereikbaar voor wie het adres kent.
const paginas = ['/', '/privacy/'];
fs.writeFileSync('dist/sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...paginas.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`),
  '</urlset>', ''].join('\n'));
fs.writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
fs.cpSync('images', 'dist/images', { recursive: true });

console.log('Website gebouwd in dist/');
