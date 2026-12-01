// Single source of TanStack Query keys. The first segment is always the audience.
// See .claude/skills/data-fetching/SKILL.md. Add keys here as hooks are migrated.
export const queryKeys = {
    me: ['me'],
    public: {
        portfolio: (filters = {}) => ['public', 'portfolio', filters],
        portfolioItem: (idOrSlug) => ['public', 'portfolio-item', String(idOrSlug)],
        reviews: (filters = {}) => ['public', 'reviews', filters],
        services: (filters = {}) => ['public', 'services', filters],
        service: (idOrSlug) => ['public', 'service', String(idOrSlug)],
    },
};
