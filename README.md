# LagoonFLIGHT website

Static site built with [Astro](https://astro.build), hosted on Cloudflare Pages. No CMS.

```sh
npm install
npm run dev       # http://localhost:4321
npm run build     # writes dist/
npm run preview   # serves dist/
```

## Cloudflare Pages settings

| Setting | Value |
|---|---|
| Root directory | `/` (this repository) |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node version | 22 (`.nvmrc`) |

`public/_headers` and `public/_redirects` are copied to `dist/` as they are.

## Preview on GitHub Pages

Every push to `main` deploys a preview to https://xaviercoiffic.github.io/lagoonflight-website/ (`.github/workflows/pages.yml`).
That build sets `PAGES_BASE=/lagoonflight-website`, which prefixes every link and marks every page `noindex`, so the preview never competes with lagoonflight.com in search. `_headers` and `_redirects` only work on Cloudflare.

## Where things live

| Path | What |
|---|---|
| `src/pages/` | One `.astro` file per URL. `about/index.astro` serves `/about/`. |
| `src/layouts/Base.astro` | The page shell: head, header, footer, assistant, shared scripts. Pages fill the `head`, `head-end` and `scripts` slots. |
| `src/components/` | Shared blocks: `Header`, `Footer`, `TourCards`, `Stars`, `Close`, `CloseWaitlist`, `RouteChart`, `Cookies`, `Sprite` (icons)… |
| `public/assets/css/site.css` | All styles. Design rules are in `../DESIGN.md`; the live kit is `/design-kit/`. |
| `public/assets/js/` | Plain JS, served as is: `site.js` (menu, Weglot, assistant), `book.js`, `waitlist.js`, `contact.js`, `phone.js`. |
| `integrations/lagoon.mjs` | After the build: adds `?v=<hash>` to CSS/JS links, writes `sitemap.xml` (without 404 and `/design-kit/`), and fails the build on any dead internal link. |
| `tools/route-chart.py` | Regenerates the route map SVG used by `RouteChart`. |

Scripts and inline styles use `is:inline` so Astro serves them untouched. In page text, `{` and `}` are Astro expressions: write `{'{'}` for a literal brace.

## Before launch

- `book.js`: set `BOOKING_API` and `AVAILABILITY_API`; set `DEMO_AVAILABILITY` and `DEMO_SUBMIT` to `false`.
- `waitlist.js`: set `WAITLIST_API`; set `WL_DEMO_SUBMIT` to `false`.
- `contact.js`: set `CONTACT_API`. Set the Turnstile site keys.
- `site.js`: set `WEGLOT_KEY` and `CHAT_API`.

While a demo switch is on and no API is set, visitors see "Request received" but nothing is delivered. The API contract is in the ops repo: `docs/06-public-api-contract.md`.
