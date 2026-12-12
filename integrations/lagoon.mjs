// Post-build steps for the static site (runs after `astro build`):
//  1. /assets/*.css|js links get ?v=<content hash>. _headers caches those files for a year
//     (immutable), so the hash is what makes browsers fetch a changed file.
//  2. sitemap.xml lists every page except 404 and the internal design kit.
//  3. Every internal href/src is checked against the built files; the build fails on a dead link.
//  4. PAGES_BASE=/repo-name (GitHub Pages preview only): every root link in the HTML and the site JS
//     gets that prefix, and every page gets noindex so the preview never competes with lagoonflight.com.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d =>
  d.isDirectory() ? walk(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);

export default function lagoon() {
  let site = 'https://lagoonflight.com';
  return {
    name: 'lagoonflight-postbuild',
    hooks: {
      'astro:config:done': ({ config }) => { if (config.site) site = config.site.replace(/\/$/, ''); },
      'astro:build:done': ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const pages = walk(out);
        const base = (process.env.PAGES_BASE || '').replace(/\/$/, '');
        if (base) {
          // Before hashing, so the ?v= hash matches the rewritten files.
          const js = join(out, 'assets/js');
          for (const f of readdirSync(js).filter(f => f.endsWith('.js'))) {
            const p = join(js, f);
            writeFileSync(p, readFileSync(p, 'utf8').replace(/(["'`])\/(?=[a-z])/g, `$1${base}/`));
          }
        }
        const hashes = new Map();
        const bust = url => {
          if (!hashes.has(url)) {
            try { hashes.set(url, url + '?v=' + createHash('sha1').update(readFileSync(join(out, url))).digest('hex').slice(0, 8)); }
            catch { hashes.set(url, url); }
          }
          return hashes.get(url);
        };
        for (const p of pages) {
          const html = readFileSync(p, 'utf8');
          const next = html.replace(/(href|src)="(\/assets\/[^"?]+\.(?:css|js))"/g, (m, a, u) => `${a}="${bust(u)}"`)
            // links to other sites open in a new tab (lagoonflight.com itself stays in the same tab)
            .replace(/<a\b[^>]*\bhref="https?:\/\/(?!(?:www\.)?lagoonflight\.com)[^"]*"[^>]*>/g, tag => {
              if (/\btarget=/.test(tag)) return tag;
              tag = /\brel="/.test(tag) ? (/\bnoopener\b/.test(tag) ? tag : tag.replace(/\brel="/, 'rel="noopener ')) : tag.replace(/>$/, ' rel="noopener">');
              return tag.replace(/>$/, ' target="_blank">');
            });
          if (next !== html) writeFileSync(p, next);
        }

        const urls = pages.map(f => '/' + relative(out, f).replace(/index\.html$/, ''))
          .filter(u => !u.endsWith('.html') && !u.startsWith('/design-kit/')).sort();
        writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${site}${u}</loc></url>`).join('\n')}\n</urlset>\n`);

        const missing = new Map();
        for (const p of pages) {
          for (const [, url] of readFileSync(p, 'utf8').matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
            if (url.startsWith('//')) continue;
            let f = join(out, decodeURIComponent(url));
            if (url.endsWith('/') || (existsSync(f) && statSync(f).isDirectory())) f = join(f, 'index.html');
            if (!existsSync(f)) (missing.get(url) ?? missing.set(url, new Set()).get(url)).add(relative(out, p));
          }
        }
        logger.info(`${pages.length} pages, ${urls.length} in sitemap.xml, ${hashes.size} assets hashed`);
        if (missing.size) {
          const lines = [...missing].map(([u, ps]) => `  ${u}  <- ${[...ps].slice(0, 3).join(', ')}${ps.size > 3 ? ` +${ps.size - 3}` : ''}`);
          throw new Error(`${missing.size} internal link(s) point to nothing:\n${lines.join('\n')}`);
        }

        if (base) {
          for (const p of pages) {
            const html = readFileSync(p, 'utf8')
              .replace(/\b(href|src|action)="\/(?!\/)/g, `$1="${base}/`)
              .replace(/\b(srcset|imagesrcset)="([^"]*)"/g, (m, a, v) => `${a}="${v.replace(/(^|,\s*)\/(?!\/)/g, `$1${base}/`)}"`)
              .replace(/<meta name="robots" content="[^"]*">\n?/g, '')
              .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">');
            writeFileSync(p, html);
          }
          writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
          writeFileSync(join(out, '.nojekyll'), '');
          logger.info(`GitHub Pages preview: links prefixed with ${base}, every page noindex`);
        }
      },
    },
  };
}
