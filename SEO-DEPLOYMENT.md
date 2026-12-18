# LuxeStore SEO deployment notes

## Included
- Brand-matched SVG favicon and web app manifest.
- Canonical URL, meta description, robots directives, Open Graph and Twitter metadata.
- JSON-LD `OnlineStore` and `WebSite` structured data; removed `priceRange` and `currenciesAccepted` from `OnlineStore` because Schema.org validation reported them as unsupported for that type.
- `robots.txt` and XML sitemap at the site root.
- Baseline security response headers.
- Long-lived caching for versioned CSS/JS assets, with safer shorter caching for unversioned icons and manifest files.
- DNS prefetch and preconnect hints for the existing Font Awesome CDN.
- Dynamic document title that retains the store name.

## Google Search Console
The supplied URL (`https://luxe-store-e0mo.onrender.com/`) identifies the property to verify; it is not itself a verification token.

After deployment:
1. Add `https://luxe-store-e0mo.onrender.com/` as a URL-prefix property in Google Search Console.
2. Choose the HTML tag method and provide the exact `google-site-verification` content value, or provide Google's downloaded HTML verification file.
3. For the HTML tag method, add this inside `public/index.html`'s `<head>`:
   `<meta name="google-site-verification" content="YOUR_EXACT_TOKEN">`
   Do not change the token. For the HTML-file method, place Google's exact file in `public/` so it is served from the domain root.
4. Deploy, then use Search Console's Verify action.
5. Submit `https://luxe-store-e0mo.onrender.com/sitemap.xml` in the Sitemaps report.

## SEO implementation note
The current storefront is a client-rendered single-page store. The sitemap therefore lists the canonical storefront URL only. Product detail overlays are not independent server-rendered URLs; avoid submitting fake product URLs until product pages have crawlable, unique URLs and server-rendered metadata. Search engines may render client-side content, but server-rendered product pages are a stronger next step for product-level SEO.

## Before production
- Confirm the store's real business name, support/contact details, return/shipping policies and social profile URLs before adding them to structured data.
- Add a real social preview image (1200x630) when brand artwork is available.
- Ensure Render persistent storage is configured for `db.json` and uploaded product images; the current `.gitignore` intentionally excludes runtime database and uploads.


## Google Search Console verification

The Google Search Console HTML meta verification tag is included in `public/index.html` inside the `<head>` section. Keep this tag on the live homepage. After deploying this exact version, open the verified property in Google Search Console and click **Verify**. Then submit `https://luxe-store-e0mo.onrender.com/sitemap.xml`.

## Validation notes for this revision

- `public/sitemap.xml` is well-formed XML and lists the canonical storefront URL. The old fixed `lastmod` value was removed because it was not generated from a verified content-modification timestamp.
- The JSON-LD parses as valid JSON and contains the `OnlineStore` and `WebSite` graph nodes. Run the live URL through Schema.org Validator and Google Rich Results Test after deployment to confirm the external validators' current results.
- JavaScript syntax checks pass for `server.js`, `public/app.js`, and `admin/admin.js`.
- Product details are still client-rendered in a modal rather than independent crawlable product pages. This revision deliberately does not invent product URLs or alter the storefront architecture/design. Strong product-level SEO requires a later, separately tested implementation of unique product URLs and server-rendered metadata.
- Lighthouse/PageSpeed and Pingdom scores require a reachable live deployment and successful test-provider retrieval. A `failed to retrieve the LHR` response is a Lighthouse report retrieval failure, not a measured performance score.
