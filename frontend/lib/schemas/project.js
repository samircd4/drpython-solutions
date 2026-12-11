import { z } from 'zod';

/** Home page "describe your task" box; the text pre-fills /start-project. */
export const projectBriefSchema = z.object({
    brief: z
        .string()
        .trim()
        .min(15, 'Add a sentence or two about what you do by hand today.')
        .max(2000, 'Keep it under 2,000 characters. You can add detail on the next page.'),
});

// ─── /start-project wizard ────────────────────────────────────────────────────
// Option lists are the owner's (from the previous wizard). Values are what the lead stores.
export const PROJECT_TYPES = [
    { value: 'Web Scraping', hint: 'Collect data from websites on a schedule' },
    { value: 'E-commerce', hint: 'A store, catalogue sync or checkout' },
    { value: 'Automation', hint: 'Replace manual exports and copy-paste' },
    { value: 'Security', hint: 'Audits and tests of an existing system' },
    { value: 'AI Agent', hint: 'LLM features or agents in your workflow' },
    { value: 'Cloud / DevOps', hint: 'Deployment, hosting and infrastructure' },
];
export const BUDGET_RANGES = ['< $1k', '$1k - $5k', '$5k - $15k', '$15k+'];
export const TIMELINES = [
    { value: 'ASAP', hint: 'Urgent' },
    { value: '1-2 months', hint: 'Standard' },
    { value: 'Flexible', hint: 'No fixed date' },
];

export const startProjectSteps = [
    z.object({
        service: z.enum(PROJECT_TYPES.map((p) => p.value), { message: 'Pick the kind of work.' }),
    }),
    z.object({
        budget: z.enum(BUDGET_RANGES).optional(),
        timeline: z.enum(TIMELINES.map((t) => t.value)).optional(),
    }),
    z.object({
        name: z.string().trim().min(2, 'Enter your name.').max(200, 'Keep your name under 200 characters.'),
        email: z.string().trim().email('Enter a valid email address.'),
        company: z.string().trim().max(200, 'Keep it under 200 characters.').optional().or(z.literal('')),
        description: z
            .string()
            .trim()
            .min(15, 'Add a sentence or two about what you need.')
            .max(5000, 'Keep it under 5,000 characters. You can share files after we reply.'),
    }),
];

/** All steps merged: validated again on final submit. */
export const startProjectSchema = startProjectSteps.reduce((acc, s) => acc.merge(s));

/** Wizard values → POST /public/leads/ body. Timeline and company have no Lead field, so they go in the description. */
export function startProjectToLead(v) {
    const extra = [v.timeline && `Timeline: ${v.timeline}`, v.company?.trim() && `Company: ${v.company.trim()}`].filter(Boolean);
    return {
        client_name: v.name.trim(),
        client_email: v.email.trim(),
        title: `${v.service} Project`,
        description: [v.description.trim(), extra.length ? `\n\n${extra.join('\n')}` : ''].join(''),
        estimated_budget: v.budget || '',
    };
}

/** Declining a project that needs approval (seller or staff): the reason is shown to the client. */
export const declineSchema = z.object({
    reason: z.string().trim().min(5, 'Say why in a few words.').max(1000, 'Keep it under 1,000 characters.'),
});

/** Wizard values → POST /client/projects/ body (a signed-in client's request). Company goes in the description. */
export function startProjectToRequest(v) {
    const company = v.company?.trim();
    return {
        kind: v.service,
        description: [v.description.trim(), company ? `\n\nCompany: ${company}` : ''].join(''),
        budget: v.budget || '',
        timeline: v.timeline || '',
    };
}
