import { z } from 'zod';
import { PRIORITIES, STAGES } from '@/lib/project-meta';

/** Edit-project dialog (/admin/projects/[id]). `value` is the contract value in dollars (Project.value). */
export const adminProjectSchema = z.object({
    title: z.string().trim().min(3, 'Give the project a title.').max(255, 'Keep it under 255 characters.'),
    description: z.string().trim().max(20_000, 'Keep the brief under 20,000 characters.'),
    value: z.coerce.number({ message: 'Enter a value.' }).min(0, 'Use 0 or more.').max(10_000_000, 'That value is too large.'),
    deadline: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date.')
        .or(z.literal('')),
    stage: z.enum(STAGES),
    priority: z.enum(PRIORITIES),
    service_id: z.string(),
    tags: z.string().max(500, 'Keep tags under 500 characters.'),
});

/** Project → edit form values. */
export const projectToForm = (p) => ({
    title: p?.title ?? '',
    description: p?.description ?? '',
    value: p?.value ?? 0,
    deadline: p?.deadline ?? '',
    stage: STAGES.includes(p?.stage) ? p.stage : 'Analysis',
    priority: PRIORITIES.includes(p?.priority) ? p.priority : 'Medium',
    service_id: p?.service_id != null ? String(p.service_id) : p?.service != null ? String(p.service) : '',
    tags: (p?.tags ?? []).join(', '),
});

/** Form values → PATCH /admin/projects/{id}/ body (ProjectAdminWriteSerializer fields). */
export const formToProjectPatch = (v) => ({
    title: v.title.trim(),
    description: v.description.trim(),
    value: Number(v.value),
    deadline: v.deadline || null,
    stage: v.stage,
    priority: v.priority,
    service: v.service_id || null,
    tags: v.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
});

/** New proposal from a project. Amount is optional, in dollars → amount_cents. */
export const adminProposalSchema = z.object({
    title: z.string().trim().min(3, 'Give the proposal a title.').max(255, 'Keep it under 255 characters.'),
    body_md: z.string().max(50_000, 'Keep it under 50,000 characters.'),
    amount: z.union([
        z.literal(''),
        z.coerce.number({ message: 'Enter an amount.' }).positive('Enter an amount above $0.').max(10_000_000),
    ]),
});

export const proposalToPayload = ({ title, body_md, amount }) => {
    const out = { title: title.trim(), body_md, status: 'draft' };
    if (amount !== '' && amount != null) out.amount_cents = Math.round(Number(amount) * 100);
    return out;
};

/** New milestone label. */
export const milestoneSchema = z.object({
    label: z.string().trim().min(2, 'Name the milestone.').max(255, 'Keep it under 255 characters.'),
});

/** Internal note on the activity log. */
export const noteSchema = z.object({
    text: z.string().trim().min(2, 'Write a note first.').max(480, 'Keep notes under 480 characters.'), // ActivityLog.action_text is 500 incl. the "📝 Note: " prefix
});
