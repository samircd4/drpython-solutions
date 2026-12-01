// Pure helpers for the public portfolio (home "Recent projects", /portfolio, /portfolio/[id]).

// Plain labels for PortfolioItem.CATEGORY_CHOICES (backend/apps/cms/models.py).
const CATEGORY_LABELS = {
    web_scraping: 'Web scraping',
    ecommerce: 'E-commerce',
    api_automation: 'APIs & automation',
};

/** "web_scraping" → "Web scraping"; unknown keys are humanised. */
export function categoryLabel(key) {
    if (!key) return '';
    if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
    const s = String(key).replace(/[_-]+/g, ' ').trim();
    return s ? s[0].toUpperCase() + s.slice(1) : '';
}

/** Tag names from `tags` ([{name}] or strings), falling back to `technologies`. */
export function projectTags(project) {
    const fromTags = (project?.tags ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
    if (fromTags.length) return fromTags;
    return (project?.technologies ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
}

export function projectHref(project) {
    return `/portfolio/${encodeURIComponent(project.slug || project.id)}`;
}

/** Cover image URL: the uploaded image wins over the external cover URL. */
export function projectCover(project, toUrl = (u) => u) {
    return toUrl(project?.image || project?.cover_image_url || '') || '';
}

/** Categories present in the data, in CATEGORY_LABELS order first, then the rest. */
export function categoriesOf(projects = []) {
    const present = [...new Set(projects.map((p) => p.category).filter(Boolean))];
    const known = Object.keys(CATEGORY_LABELS).filter((k) => present.includes(k));
    return [...known, ...present.filter((k) => !known.includes(k)).sort()];
}

/** "2026-07-26T23:36:30Z" → "July 2026" (UTC, so SSR and browser agree). */
export function monthYear(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Prefill for /start-project?brief= so "similar project" leads arrive with context. */
export function similarProjectHref(project) {
    const brief = `I'd like something similar to your "${project.title}" project.`;
    return `/start-project?brief=${encodeURIComponent(brief)}`;
}
