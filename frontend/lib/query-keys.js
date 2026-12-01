// Single source of TanStack Query keys. The first segment is always the audience.
// See .claude/skills/data-fetching/SKILL.md. Add keys here as hooks are migrated.
export const queryKeys = {
    me: ['me'],
    public: {
        portfolio: (filters = {}) => ['public', 'portfolio', filters],
        reviews: (filters = {}) => ['public', 'reviews', filters],
    },
};
