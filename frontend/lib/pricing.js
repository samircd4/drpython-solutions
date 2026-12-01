// Pricing page content. This is the owner's business data (prices, terms, inclusions):
// edit it here, not in components. Copied verbatim from the previous components/Pricing.jsx.

export const plans = [
    {
        id: 'starter',
        name: 'Starter',
        badge: null,
        price: '$499',
        suffix: 'one-time',
        description: 'Perfect for small businesses that need a single focused solution delivered fast.',
        cta: 'Get Started',
        ctaHref: '/start-project',
        features: [
            { text: '1 core service (Scraping, API, or E-commerce)', included: true },
            { text: '2 revision rounds', included: true },
            { text: '14-day delivery estimate', included: true },
            { text: 'Basic technical documentation', included: true },
            { text: 'Email support', included: true },
            { text: 'Code repository handoff', included: false },
            { text: 'Priority support channel', included: false },
            { text: '30-day post-launch support', included: false },
            { text: 'Cloud deployment', included: false },
            { text: 'Custom SLA agreement', included: false },
        ],
    },
    {
        id: 'professional',
        name: 'Professional',
        badge: 'Most Popular',
        price: '$1,999',
        suffix: 'one-time',
        description: 'For growing businesses that need multiple integrated systems and full handoff.',
        cta: 'Start Project',
        ctaHref: '/start-project',
        features: [
            { text: 'Up to 3 core services bundled', included: true },
            { text: 'Full REST API integration', included: true },
            { text: '3 revision rounds', included: true },
            { text: '30-day delivery estimate', included: true },
            { text: 'Full technical documentation', included: true },
            { text: 'Code repository handoff', included: true },
            { text: 'Priority email support', included: true },
            { text: '30-day post-launch support', included: true },
            { text: 'Cloud deployment', included: false },
            { text: 'Custom SLA agreement', included: false },
        ],
    },
    {
        id: 'enterprise',
        name: 'Enterprise',
        badge: null,
        price: '$4,999',
        suffix: 'starting from',
        description: 'Industrial-grade systems with dedicated support, SLA, and full cloud deployment.',
        cta: 'Book a Call',
        ctaHref: '/contact',
        features: [
            { text: 'All 6 core services available', included: true },
            { text: 'Unlimited revision rounds', included: true },
            { text: 'Custom delivery timeline', included: true },
            { text: 'Full technical documentation', included: true },
            { text: 'Code repository handoff', included: true },
            { text: 'Dedicated Slack / WhatsApp channel', included: true },
            { text: '60-day post-launch support', included: true },
            { text: 'Cloud deployment included', included: true },
            { text: 'Custom SLA agreement', included: true },
            { text: 'Monthly retainer option', included: true },
        ],
    },
    {
        id: 'custom',
        name: 'Custom',
        badge: null,
        price: "Let's Talk",
        suffix: 'bespoke quote',
        description: 'Have a unique scope or ongoing needs? We\'ll scope, price, and structure it just for you.',
        cta: 'Contact Us',
        ctaHref: '/contact',
        features: [
            { text: 'Fully bespoke project scope', included: true },
            { text: 'Retainer & milestone billing', included: true },
            { text: 'NDA signing available', included: true },
            { text: 'Dedicated project manager', included: true },
            { text: 'All Enterprise features included', included: true },
            { text: 'White-label delivery option', included: true },
            { text: 'Long-term partnership pricing', included: true },
            { text: 'Multi-system architecture', included: true },
            { text: 'Team augmentation available', included: true },
            { text: 'On-demand support contract', included: true },
        ],
    },
];

export const pricingFaqs = [
    {
        q: 'How does payment work?',
        a: 'We work with a 50% upfront deposit and 50% on delivery for Starter and Professional plans. Enterprise and Custom projects use milestone-based payment schedules agreed upon before work begins.',
    },
    {
        q: 'Can I upgrade my plan mid-project?',
        a: 'Yes. If your scope grows during development, we\'ll recalculate and issue an addendum. You only pay the difference — no penalty for upgrading.',
    },
    {
        q: 'Do you offer refunds?',
        a: 'The upfront deposit is non-refundable once development begins. If we fail to deliver within the agreed scope and timeline, we\'ll issue a full credit or partial refund depending on project stage.',
    },
    {
        q: 'Do you sign NDAs?',
        a: 'Absolutely. We routinely sign NDAs for all client engagements upon request, especially for proprietary automation systems and e-commerce engines.',
    },
    {
        q: 'What technologies do you use?',
        a: 'Our core stack is Python / Django for backend systems, Next.js / React for frontends, and PostgreSQL for data. We use Playwright, Scrapy, and custom proxy networks for industrial scraping.',
    },
    {
        q: 'How long does a project take?',
        a: 'Starter projects typically ship in 14 days. Professional in 30 days. Enterprise timelines are scoped per project. We always agree on a timeline before any deposit is taken.',
    },
];

export const everyProjectIncludes = [
    { title: 'Clean Architecture', desc: 'Every system is built with separation of concerns, clear folder structures, and commented code.' },
    { title: 'Security First', desc: 'All deliverables are hardened against common attack vectors — SQL injection, XSS, CSRF, and rate limiting.' },
    { title: 'Deployment Ready', desc: 'We ship Docker-ready, environment-variable-driven code that deploys with a single command.' },
    { title: 'Performance Optimised', desc: 'Database indexes, query optimisation, and caching strategies baked in from day one.' },
    { title: 'Git Repository', desc: 'All code is delivered via a clean, organised Git repository with meaningful commit history.' },
    { title: 'Direct Communication', desc: 'You work directly with the engineer building your system — no account managers, no delays.' },
];
