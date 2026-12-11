'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';
import { formToProjectPatch, proposalToPayload } from '@/lib/schemas/admin-project';
import { STAGE_LABEL, applyLifecycle, statusLabel } from '@/lib/project-meta';

const LISTS = ['admin', 'projects'];
// DRF errors: { detail } or { field: [message] }; show the first message the server gave.
const firstError = (data) =>
    data && typeof data === 'object' ? data.detail || Object.values(data).flat().find((v) => typeof v === 'string') : null;
const fail = (fallback) => (err) => toast.error(firstError(err?.data) || err?.message || fallback);

/** One request for the board and table (status + milestone counts come from the list API). */
export function useAdminProjects(filters = {}) {
    return useQuery({
        queryKey: queryKeys.admin.projects(filters),
        queryFn: () => api.getAdminProjects(filters),
        select: toList,
    });
}

export function useAdminProject(id) {
    return useQuery({
        queryKey: queryKeys.admin.project(id),
        queryFn: () => api.getAdminProjectDetail(id),
        enabled: Boolean(id),
    });
}

/**
 * After a project change: its detail, every project list, and the dashboard numbers. Staff can also
 * work from /dashboard/projects/[id], which reads the client endpoint, so that copy is refreshed too.
 */
function useInvalidateProject(id) {
    const qc = useQueryClient();
    return () => {
        if (id) {
            qc.invalidateQueries({ queryKey: queryKeys.admin.project(id) });
            qc.invalidateQueries({ queryKey: queryKeys.client.project(id) });
        }
        qc.invalidateQueries({ queryKey: LISTS });
        qc.invalidateQueries({ queryKey: queryKeys.admin.stats });
        qc.invalidateQueries({ queryKey: queryKeys.admin.activity });
    };
}

function quickPatchMessage(id, patch) {
    if (patch.stage) return patch.stage === 'Complete' ? `${id} marked complete` : `${id} moved to ${STAGE_LABEL[patch.stage] ?? patch.stage}`;
    if (patch.status) return `${id} is now ${statusLabel(patch.status).toLowerCase()}`;
    return `${id} updated`;
}

/**
 * Board and list quick actions: PATCH { stage } (drag, Move to stage) or { status } (Set status).
 * Applied optimistically to every cached list with the server's lifecycle rules, rolled back on error.
 */
export function useQuickProjectPatch() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, patch }) => api.updateAdminProject(id, patch),
        onMutate: async ({ id, patch }) => {
            await qc.cancelQueries({ queryKey: LISTS });
            const snapshots = qc.getQueriesData({ queryKey: LISTS });
            for (const [key, data] of snapshots) {
                if (!data) continue;
                const update = (rows) => rows.map((p) => (p.id === id ? applyLifecycle(p, patch) : p));
                qc.setQueryData(key, Array.isArray(data) ? update(data) : { ...data, results: update(data.results ?? []) });
            }
            return { snapshots };
        },
        onError: (err, _v, ctx) => {
            for (const [key, data] of ctx?.snapshots ?? []) qc.setQueryData(key, data);
            const d = err?.data;
            toast.error(d?.stage?.[0] || d?.status?.[0] || d?.detail || err?.message || 'Could not update the project');
        },
        onSuccess: (_d, { id, patch }) => toast.success(quickPatchMessage(id, patch)),
        // Stage and status move together, so the dashboard numbers and activity feed change too.
        onSettled: (_d, _e, { id }) => {
            qc.invalidateQueries({ queryKey: LISTS });
            qc.invalidateQueries({ queryKey: queryKeys.admin.project(id) });
            qc.invalidateQueries({ queryKey: queryKeys.admin.stats });
            qc.invalidateQueries({ queryKey: queryKeys.admin.activity });
        },
    });
}

export function useUpdateProject(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (values) => api.updateAdminProject(id, formToProjectPatch(values)),
        onSuccess: () => {
            toast.success('Project updated');
            invalidate();
        },
        // Field errors are mapped onto the form by the caller.
        onError: (err) => {
            if (!err?.data || err.data.detail) toast.error(err?.data?.detail || err?.message || 'Could not update the project');
        },
    });
}

/** Partial PATCH for quick edits (stage, priority, status, service) from the details card. */
export function usePatchProject(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (patch) => api.updateAdminProject(id, patch),
        onSuccess: () => {
            toast.success('Project updated');
            invalidate();
        },
        onError: fail('Could not update the project'),
    });
}

/** complete | cancel */
export function useProjectStatus(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (action) => (action === 'complete' ? api.completeAdminProject(id) : api.cancelAdminProject(id)),
        onSuccess: (_d, action) => {
            toast.success(action === 'complete' ? 'Project marked complete' : 'Project cancelled');
            invalidate();
        },
        onError: fail('Could not change the project status'),
    });
}

/** Staff approve a project that needs approval (→ active), assigning `assignedTo` (a user id). */
export function useApproveAdminProject(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (assignedTo) => api.approveAdminProject(id, assignedTo),
        onSuccess: () => {
            toast.success('Project approved');
            invalidate();
        },
        onError: fail('Could not approve the project'),
    });
}

/** Staff decline a project that needs approval, with a reason (→ cancelled). */
export function useDeclineAdminProject(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (reason) => api.declineAdminProject(id, reason),
        onSuccess: () => {
            toast.success('Project declined');
            invalidate();
        },
        onError: fail('Could not decline the project'),
    });
}

// ─── Milestones ──────────────────────────────────────────────────────────────

/** Optimistic edit of the cached project detail (admin page and dashboard page); returns a rollback. */
function useOptimisticProject(id) {
    const qc = useQueryClient();
    return async (update) => {
        const keys = [queryKeys.admin.project(id), queryKeys.client.project(id)];
        await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey })));
        const previous = keys.map((key) => qc.getQueryData(key));
        keys.forEach((key, i) => previous[i] && qc.setQueryData(key, update(previous[i])));
        return () => keys.forEach((key, i) => qc.setQueryData(key, previous[i]));
    };
}

export function useAddMilestone(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: ({ label, order_index }) => api.createMilestone(id, label, order_index),
        onSuccess: () => {
            toast.success('Milestone added');
            invalidate();
        },
        onError: fail('Could not add the milestone'),
    });
}

export function useToggleMilestone(id) {
    const invalidate = useInvalidateProject(id);
    const optimistic = useOptimisticProject(id);
    return useMutation({
        mutationFn: ({ milestoneId, done }) => api.updateMilestone(id, milestoneId, { done }),
        onMutate: ({ milestoneId, done }) =>
            optimistic((p) => ({
                ...p,
                milestones: (p.milestones ?? []).map((m) => (m.id === milestoneId ? { ...m, done } : m)),
            })).then((rollback) => ({ rollback })),
        onError: (err, _v, ctx) => {
            ctx?.rollback?.();
            toast.error(err?.message || 'Could not update the milestone');
        },
        onSettled: invalidate,
    });
}

/** Save a new order: one PATCH per milestone whose index changed. */
export function useReorderMilestones(id) {
    const invalidate = useInvalidateProject(id);
    const optimistic = useOptimisticProject(id);
    return useMutation({
        mutationFn: async (ordered) => {
            for (const [i, m] of ordered.entries()) {
                if (m.order_index !== i) await api.updateMilestone(id, m.id, { order_index: i });
            }
        },
        onMutate: (ordered) =>
            optimistic((p) => ({ ...p, milestones: ordered.map((m, i) => ({ ...m, order_index: i })) })).then((rollback) => ({
                rollback,
            })),
        onError: (err, _v, ctx) => {
            ctx?.rollback?.();
            toast.error(err?.message || 'Could not save the new order');
        },
        onSuccess: () => toast.success('Milestone order saved'),
        onSettled: invalidate,
    });
}

export function useDeleteMilestone(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (milestoneId) => api.deleteMilestone(id, milestoneId),
        onSuccess: () => {
            toast.success('Milestone deleted');
            invalidate();
        },
        onError: fail('Could not delete the milestone'),
    });
}

// ─── Files, notes, portfolio image ───────────────────────────────────────────

export function useUploadProjectFile(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (file) => api.uploadAdminProjectFile(id, file),
        onSuccess: (_d, file) => {
            toast.success(`${file.name} uploaded`);
            invalidate();
        },
        onError: fail('Could not upload the file'),
    });
}

export function useDeleteProjectFile(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (fileId) => api.deleteAdminProjectFile(id, fileId),
        onSuccess: () => {
            toast.success('File deleted');
            invalidate();
        },
        onError: fail('Could not delete the file'),
    });
}

export function useAddNote(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (text) => api.addProjectNote(id, text),
        onSuccess: () => {
            toast.success('Note added');
            invalidate();
        },
        onError: fail('Could not add the note'),
    });
}

export function useDeleteNote(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (noteId) => api.deleteProjectNote(id, noteId),
        onSuccess: () => {
            toast.success('Note deleted');
            invalidate();
        },
        onError: fail('Could not delete the note'),
    });
}

export function usePortfolioImage(id) {
    const invalidate = useInvalidateProject(id);
    return useMutation({
        mutationFn: (file) =>
            file
                ? api.uploadProjectPortfolioImage(id, file)
                : api.updateAdminProject(id, { completion_image_url: '', portfolio_image: null }),
        onSuccess: (_d, file) => {
            toast.success(file ? 'Portfolio image uploaded' : 'Portfolio image removed');
            invalidate();
        },
        onError: fail('Could not update the portfolio image'),
    });
}

// ─── Billing from a project ──────────────────────────────────────────────────

export function useCreateProposal(id) {
    const invalidate = useInvalidateProject(id);
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (values) => api.createAdminProjectProposal(id, proposalToPayload(values)),
        onSuccess: () => {
            toast.success('Proposal saved as a draft');
            invalidate();
            qc.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
        },
        onError: (err) => {
            if (!err?.data || err.data.detail) toast.error(err?.data?.detail || err?.message || 'Could not create the proposal');
        },
    });
}
