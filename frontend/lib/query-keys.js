// Single source of TanStack Query keys. The first segment is always the audience.
// See .claude/skills/data-fetching/SKILL.md. Add keys here as hooks are migrated.
export const queryKeys = {
    me: ['me'],
    // Signed-in account settings, the same for every role.
    account: {
        sessions: ['account', 'sessions'],
        usernameCheck: (username) => ['account', 'username-check', username],
    },
    public: {
        portfolio: (filters = {}) => ['public', 'portfolio', filters],
        portfolioItem: (idOrSlug) => ['public', 'portfolio-item', String(idOrSlug)],
        reviews: (filters = {}) => ['public', 'reviews', filters],
        services: (filters = {}) => ['public', 'services', filters],
        blog: (filters = {}) => ['public', 'blog', filters],
        blogPost: (slug) => ['public', 'blog-post', String(slug)],
        blogComments: (slug) => ['public', 'blog-comments', String(slug)],
        service: (idOrSlug) => ['public', 'service', String(idOrSlug)],
        serviceCategories: ['public', 'service-categories'],
        sellers: (filters = {}) => ['public', 'sellers', filters],
        sellerFacets: ['public', 'seller-facets'],
        seller: (slug) => ['public', 'seller', String(slug)],
        sellerReviews: (slug, page = 1) => ['public', 'seller-reviews', String(slug), page],
    },
    // Client and seller conversations (/client/chat/, /seller/chat/). Lists depend on the
    // dashboard mode; a thread's messages are the same in both, so they're keyed by id only.
    member: {
        chat: {
            all: ['member', 'chat'],
            support: (mode) => ['member', 'chat', 'support', mode],
            threads: (mode) => ['member', 'chat', 'threads', mode],
            messages: (threadId) => ['member', 'chat', 'messages', String(threadId)],
            seller: (ref) => ['member', 'chat', 'seller', String(ref)],
            // The other side of a direct conversation + the orders between the two (per mode).
            peer: (mode, threadId) => ['member', 'chat', 'peer', mode, String(threadId)],
        },
    },
    // An invoice PDF (a Blob) for the preview dialog; scope is 'client' or 'admin'.
    invoicePdf: (scope, id) => ['invoice-pdf', scope, String(id)],
    client: {
        // Projects with their detail (files, milestones), as the buyer dashboard shows them.
        projects: ['client', 'projects'],
        // One project page as the buyer (staff read it through the same endpoint).
        project: (id) => ['client', 'project', String(id)],
        projectReview: (id) => ['client', 'project-review', String(id)],
        // Invoices and proposals across the buyer's projects; keyed by the project ids they cover.
        billing: (projectIds = []) => ['client', 'billing', projectIds],
        notifications: ['client', 'notifications'],
        notificationsUnread: ['client', 'notifications', 'unread'],
        chat: {
            thread: ['client', 'chat', 'thread'],
            teamStats: ['client', 'chat', 'team-stats'],
        },
    },
    seller: {
        // Assigned projects with their detail (invoices and proposals are embedded).
        projects: ['seller', 'projects'],
        // One project page in seller mode: { view: 'seller' | 'client', project }.
        project: (id) => ['seller', 'project', String(id)],
        notifications: ['seller', 'notifications'],
        notificationsUnread: ['seller', 'notifications', 'unread'],
        projectReview: (id) => ['seller', 'project-review', String(id)],
        // Earnings and counts for the seller header (GET /seller/stats/).
        stats: ['seller', 'stats'],
        // The seller's own case studies; one entry is keyed under the list (see useCmsEntry).
        portfolio: ['seller', 'portfolio'],
        // The seller's own blog posts (one post keyed under the list), and tag names for the editor.
        blog: ['seller', 'blog'],
        tags: ['seller', 'tags'],
        services: ['seller', 'services'],
        service: (id) => ['seller', 'services', String(id)],
        // The seller's own public-profile editor (GET/PATCH /seller/profile/) and its leads.
        profile: ['seller', 'profile'],
        leads: ['seller', 'leads'],
    },
    admin: {
        stats: ['admin', 'stats'],
        activity: ['admin', 'activity'],
        leads: ['admin', 'leads'],
        reviews: ['admin', 'reviews'],
        clients: ['admin', 'clients'],
        sellers: ['admin', 'sellers'],
        guestSessions: ['admin', 'guest-sessions'],
        chat: {
            thread: (threadId) => ['admin', 'chat', 'thread', String(threadId)],
            guest: (sessionId) => ['admin', 'chat', 'guest', String(sessionId)],
            peerStats: (lookup) => ['admin', 'chat', 'peer-stats', String(lookup)],
            // A member's unsent text in their support thread (live only, never fetched).
            draft: (threadId) => ['admin', 'chat', 'draft', String(threadId)],
            // Client↔seller conversations (staff read-only).
            direct: ['admin', 'chat', 'direct'],
            directThread: (threadId) => ['admin', 'chat', 'direct', String(threadId)],
        },
        billing: {
            all: ['admin', 'billing'],
            stats: ['admin', 'billing', 'stats'],
            invoices: ['admin', 'billing', 'invoices'],
            proposals: ['admin', 'billing', 'proposals'],
            payments: ['admin', 'billing', 'payments'],
        },
        cms: {
            all: ['admin', 'cms'],
            portfolio: ['admin', 'cms', 'portfolio'],
            blog: ['admin', 'cms', 'blog'],
            tags: ['admin', 'cms', 'tags'],
            comments: (postId) => ['admin', 'cms', 'comments', String(postId)],
        },
        services: ['admin', 'services'],
        service: (id) => ['admin', 'services', String(id)],
        projects: (filters = {}) => ['admin', 'projects', filters],
        project: (id) => ['admin', 'project', String(id)],
    },
};
