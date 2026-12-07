'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

// /dashboard/projects/[id] for buyers, sellers and staff. Buyers and staff read the client endpoint
// (staff pass its owner filter) and staff edit through the admin hooks in useAdminProjects, which
// refresh queryKeys.client.project too. Sellers read and edit through /seller/projects/{id}/….

const errorText = (err, fallback) => err?.data?.detail || err?.data?.status?.[0] || err?.message || fallback;

// A seller can also buy: a project they aren't assigned to is a 404 on the seller endpoint, so
// they get the buyer view of it, marked with _buyerView.
async function loadAsSeller(id) {
    try {
        return await api.getSellerProjectDetail(id);
    } catch (err) {
        if (err?.status !== 403 && err?.status !== 404) throw err;
        return { ...(await api.getClientProjectDetail(id)), _buyerView: true };
    }
}

/** The project for the active dashboard role ('seller' | 'buyer'). */
export function useProjectDetail(id, role, { enabled = true } = {}) {
    const seller = role === 'seller';
    return useQuery({
        queryKey: seller ? queryKeys.seller.project(id) : queryKeys.client.project(id),
        queryFn: () => (seller ? loadAsSeller(id) : api.getClientProjectDetail(id)),
        enabled: Boolean(id) && enabled,
        // 404 / 403 are final; retrying only delays the "not found" state.
        retry: (count, err) => ![403, 404].includes(err?.status) && count < 2,
    });
}

/** Who is acting on the page: 'staff', 'seller' (assigned) or 'client'. */
export function viewerOf({ currentUser, activeRole, project }) {
    if (currentUser?.is_staff) return 'staff';
    if (activeRole === 'seller' && project && !project._buyerView) return 'seller';
    return 'client';
}

// ─── Seller edits ────────────────────────────────────────────────────────────

function useSellerInvalidate(id) {
    const qc = useQueryClient();
    return () =>
        Promise.all([
            qc.invalidateQueries({ queryKey: queryKeys.seller.project(id) }),
            qc.invalidateQueries({ queryKey: queryKeys.seller.projects }),
        ]);
}

/** Optimistic edit of the cached seller project; returns a rollback. */
function useSellerOptimistic(id) {
    const qc = useQueryClient();
    const key = queryKeys.seller.project(id);
    return async (update) => {
        await qc.cancelQueries({ queryKey: key });
        const previous = qc.getQueryData(key);
        if (previous) qc.setQueryData(key, update(previous));
        return () => qc.setQueryData(key, previous);
    };
}

function useSellerMutation(id, mutationFn, success, failure) {
    const invalidate = useSellerInvalidate(id);
    return useMutation({
        mutationFn,
        onSuccess: (data, vars) => {
            if (success) toast.success(typeof success === 'function' ? success(data, vars) : success);
            return invalidate();
        },
        onError: (err) => toast.error(errorText(err, failure)),
    });
}

export function useSellerAddMilestone(id) {
    return useSellerMutation(
        id,
        ({ label, order_index }) => api.addSellerMilestone(id, { label, done: false, order_index }),
        'Milestone added',
        'Could not add the milestone',
    );
}

export function useSellerToggleMilestone(id) {
    const invalidate = useSellerInvalidate(id);
    const optimistic = useSellerOptimistic(id);
    return useMutation({
        mutationFn: ({ milestoneId, done }) => api.updateSellerMilestone(id, milestoneId, { done }),
        onMutate: async ({ milestoneId, done }) => ({
            rollback: await optimistic((p) => ({
                ...p,
                milestones: (p.milestones ?? []).map((m) => (m.id === milestoneId ? { ...m, done } : m)),
            })),
        }),
        onError: (err, _v, ctx) => {
            ctx?.rollback?.();
            toast.error(errorText(err, 'Could not update the milestone'));
        },
        onSettled: invalidate,
    });
}

/** Save a new order: one PATCH per milestone whose index changed. */
export function useSellerReorderMilestones(id) {
    const invalidate = useSellerInvalidate(id);
    const optimistic = useSellerOptimistic(id);
    return useMutation({
        mutationFn: async (ordered) => {
            for (const [i, m] of ordered.entries()) {
                if (m.order_index !== i) await api.updateSellerMilestone(id, m.id, { order_index: i });
            }
        },
        onMutate: async (ordered) => ({
            rollback: await optimistic((p) => ({ ...p, milestones: ordered.map((m, i) => ({ ...m, order_index: i })) })),
        }),
        onError: (err, _v, ctx) => {
            ctx?.rollback?.();
            toast.error(errorText(err, 'Could not save the new order'));
        },
        onSuccess: () => toast.success('Milestone order saved'),
        onSettled: invalidate,
    });
}

export function useSellerDeleteMilestone(id) {
    return useSellerMutation(id, (milestoneId) => api.deleteSellerMilestone(id, milestoneId), 'Milestone deleted', 'Could not delete the milestone');
}

export function useSellerUploadFile(id) {
    return useSellerMutation(
        id,
        (file) => {
            const body = new FormData();
            body.append('file', file);
            body.append('name', file.name);
            return api.uploadSellerProjectFile(id, body);
        },
        (_d, file) => `${file.name} uploaded`,
        'Could not upload the file',
    );
}

export function useSellerDeleteFile(id) {
    return useSellerMutation(id, (fileId) => api.deleteSellerProjectFile(id, fileId), 'File deleted', 'Could not delete the file');
}

/** A File uploads the portfolio image; null removes it. */
export function useSellerPortfolioImage(id) {
    return useSellerMutation(
        id,
        (file) =>
            file
                ? api.uploadSellerPortfolioImage(id, file)
                : api.updateSellerProject(id, { completion_image_url: '', portfolio_image: null }),
        (_d, file) => (file ? 'Portfolio image uploaded' : 'Portfolio image removed'),
        'Could not update the portfolio image',
    );
}

/** The seller hooks in the shape MilestonesPanel and FilesPanel take (the admin hooks are their default). */
export const sellerMilestoneHooks = {
    useAdd: useSellerAddMilestone,
    useToggle: useSellerToggleMilestone,
    useReorder: useSellerReorderMilestones,
    useDelete: useSellerDeleteMilestone,
};
export const sellerFileHooks = { useUpload: useSellerUploadFile, useDelete: useSellerDeleteFile };

// ─── Lifecycle ───────────────────────────────────────────────────────────────

function useInvalidateEverywhere(id) {
    const qc = useQueryClient();
    return () =>
        Promise.all(
            [
                queryKeys.client.project(id),
                queryKeys.seller.project(id),
                queryKeys.client.projects,
                queryKeys.seller.projects,
                queryKeys.admin.project(id),
                ['admin', 'projects'],
            ].map((queryKey) => qc.invalidateQueries({ queryKey })),
        );
}

const CANCEL = {
    staff: (id) => api.cancelAdminProject(id),
    seller: (id) => api.updateSellerProject(id, { status: 'cancelled' }),
    client: (id) => api.cancelClientProject(id),
};

/** Cancel as 'staff' | 'seller' | 'client'. The caller leaves the page on success. */
export function useCancelProject(id, viewer) {
    const invalidate = useInvalidateEverywhere(id);
    return useMutation({
        mutationFn: () => CANCEL[viewer](id),
        onSuccess: () => {
            toast.success('Project cancelled.');
            return invalidate();
        },
        onError: (err) => toast.error(errorText(err, 'The project was not cancelled.')),
    });
}

/** Mark complete as 'staff' | 'seller', with an optional preview image (File). */
export function useCompleteProject(id, viewer) {
    const invalidate = useInvalidateEverywhere(id);
    return useMutation({
        mutationFn: (image) => (viewer === 'staff' ? api.completeAdminProject(id, image) : api.completeSellerProject(id, image)),
        onSuccess: () => {
            toast.success(viewer === 'staff' ? 'Project marked complete.' : 'Project marked complete. The client has been asked for a review.');
            return invalidate();
        },
        onError: (err) => toast.error(errorText(err, 'The project was not marked complete.')),
    });
}

// ─── The client's review ─────────────────────────────────────────────────────

/** The client's review of the project, or null before they write one (the API answers 404). */
export function useClientProjectReview(id, { enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.client.projectReview(id),
        queryFn: async () => {
            try {
                return await api.getProjectReview(id);
            } catch (err) {
                if (err?.status === 404) return null;
                throw err;
            }
        },
        enabled: Boolean(id) && enabled,
    });
}

export function useSubmitClientReview(id) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (values) => api.submitProjectReview(id, values),
        onSuccess: (review) => {
            toast.success('Thanks for your review.');
            qc.setQueryData(queryKeys.client.projectReview(id), review);
            return qc.invalidateQueries({ queryKey: queryKeys.client.project(id) });
        },
        onError: (err) => toast.error(errorText(err, 'Could not send your review. Please try again.')),
    });
}
