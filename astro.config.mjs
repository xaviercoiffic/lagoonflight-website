// LagoonFLIGHT website: static Astro build for Cloudflare Pages.
// Build command: npm run build · Output directory: dist
import { defineConfig } from 'astro/config';
import lagoon from './integrations/lagoon.mjs';

export default defineConfig({
  site: 'https://lagoonflight.com',
  output: 'static',
  trailingSlash: 'always',
  // /about/ -> dist/about/index.html, same URLs as before. Weglot serves /fr/ etc., so no Astro i18n routes.
  build: { format: 'directory' },
  // Keep the HTML readable; Cloudflare compresses on the wire.
  compressHTML: false,
  devToolbar: { enabled: false },
  integrations: [lagoon()],
});
