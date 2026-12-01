'use client';

// Country auto-detection for the sign-up form, from the visitor's IP.
// The browser language is not a location ("en-US" is the default almost everywhere),
// so this asks a free, keyless geo-IP service that allows browser (CORS) calls.
// Providers are tried in order; the first answer wins. Any failure (offline, blocked,
// rate limited, timeout) returns '' so the optional field stays empty instead of wrong.
// (ipapi.co, used by the old page, now answers browsers with a 403 bot challenge.)

const TIMEOUT_MS = 3000;

const countryName = (code) => {
    if (!/^[A-Z]{2}$/i.test(code || '')) return '';
    try {
        return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) || '';
    } catch {
        return '';
    }
};

export const GEO_PROVIDERS = [
    // https://country.is (open source): {"ip":"…","country":"BD"}
    { url: 'https://api.country.is/', read: (d) => countryName(d?.country) },
    // https://www.geojs.io: {"country":"BD","name":"Bangladesh",…}
    { url: 'https://get.geojs.io/v1/ip/country.json', read: (d) => d?.name || countryName(d?.country) },
];

async function ask(provider, fetchImpl, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetchImpl(provider.url, { signal: controller.signal, credentials: 'omit' });
        if (!res.ok) return '';
        const name = provider.read(await res.json());
        return typeof name === 'string' ? name.trim() : '';
    } catch {
        return '';
    } finally {
        clearTimeout(timer);
    }
}

export async function detectCountry({ fetchImpl = fetch, timeoutMs = TIMEOUT_MS, providers = GEO_PROVIDERS } = {}) {
    for (const provider of providers) {
        const name = await ask(provider, fetchImpl, timeoutMs);
        if (name) return name;
    }
    return '';
}
