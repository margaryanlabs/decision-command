# VETO Charts public search release

The Charts SSR build serves the sitemap and robots policy from the same release as the website. The public allowlist in `src/lib/veto-charts-public-seo.ts` owns canonical URLs, localized titles, descriptions and social metadata. Routes need substantial public SSR content in both languages before entering the allowlist.

- English uses the clean path. Russian uses `?lang=ru`. Both versions link to themselves and to each other and declare English as `x-default`.
- Armenian Academy content remains selectable via `?lang=hy`. This first search release publishes English and Russian only.
- Campaign query parameters canonicalize to the clean locale URL. Explicit English and trailing slash aliases redirect permanently. The old Help Center FAQ view redirects to the dedicated FAQ.
- Account, billing, checkout, support requests and operator queue, bot workspaces, internal routes and endpoints, 404s, and preview hosts return `X-Robots-Tag: noindex, nofollow`. Private HTML remains crawlable for crawlers to observe the directive. Robots policies apply to search indexing. Account and endpoint authorization still enforce access.
- `robots.txt` advertises the sitemap on the production hostname. Preview builds served on other hosts carry noindex and omit the sitemap declaration. The sitemap still returns XML for local QA.
- Organization, WebSite, WebApplication, Book and LearningResource markup describe information published on the page. The markup claims no ratings, returns or paid offering availability.

## Validate the candidate

Build and run the project with the existing Charts product environment and QA credentials. Then run:

```bash
node scripts/veto-charts-public-seo-qa.mjs http://127.0.0.1:3486
```

The script connects to the local SSR server. It sends the production Host header to verify the production indexing policy and a preview Host header to check exclusion. It exercises every sitemap URL with JavaScript off, alternate reciprocity, canonical metadata, redirects, noindex and the social image.

## Publish and verify

1. After the approved Render release, fetch [sitemap.xml](https://vetointelligence.com/sitemap.xml) and [robots.txt](https://vetointelligence.com/robots.txt) on the public domain. Verify HTTP 200, the XML media type, and the production sitemap declaration. Inspect the server-rendered HTML on a representative English and Russian URL and inspect the response headers on an account URL. Recheck these whenever Render routing or domains change.
2. In [Google Search Console](https://search.google.com/search-console), open the verified domain property `vetointelligence.com`. An owner can verify the domain with a DNS TXT record if the property is new or delegate access to the person submitting and reviewing. Submit `https://vetointelligence.com/sitemap.xml` under Sitemaps. Use URL Inspection on the home page, both language variants of `/veto-charts`, `/helix-private`, `/academy` and `/support`. Compare the user-declared canonical with Google's selected canonical when the data is available.
3. In [Bing Webmaster Tools](https://www.bing.com/webmasters), open the verified site or import the verified Google property. Use an account authorized to submit sitemaps. Submit the same HTTPS sitemap and inspect the same URLs in Bing URL Inspection.
4. Check the actual coverage and indexing reports after the engines process the sitemap. Follow up on fetch errors, unexpected canonicals and noindex exclusions. Check field Core Web Vitals in Search Console or PageSpeed Insights when there is data for the public release.

Search materials from [Google](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [Google localized versions](https://developers.google.com/search/docs/specialty/international/localized-versions) and [Bing](https://www.bing.com/webmasters/help/sitemaps-3b5cf6ed).
