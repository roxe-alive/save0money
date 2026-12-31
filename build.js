const fs = require('node:fs');
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL || (host ? 'https://' + host : 'http://localhost:3000');
fs.cpSync('public', 'dist', { recursive: true });
for (const f of ['index.html', 'robots.txt', 'sitemap.xml'])
  fs.writeFileSync('dist/' + f, fs.readFileSync('dist/' + f, 'utf8').replaceAll('__SITE__', site));
