// The public site's canonical origin: metadataBase, canonical links, JSON-LD,
// sitemap.xml and robots.txt all build absolute URLs from it.
// NEXT_PUBLIC_SITE_URL overrides it (staging, local); it is baked in at build time.
export const PRODUCTION_SITE_URL = 'https://drpythonsolutions.com';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || PRODUCTION_SITE_URL).replace(/\/+$/, '');

// Only the production origin may be indexed; robots.js blocks everything else.
export const IS_PRODUCTION_SITE = SITE_URL === PRODUCTION_SITE_URL;
