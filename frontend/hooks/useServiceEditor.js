'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';
import { uploadErrorMessage } from '@/lib/media';

/**
 * The service editor runs in two areas over the same payload:
 * - admin: /admin/services/ (can also publish, feature and badge; no review needed)
 * - seller: /seller/services/ (own listings only; new listings and changes wait for staff review)
 */
export const SERVICE_SCOPES = {
    admin: {
        listHref: '/admin/services',
        listLabel: 'Services',
        needsReview: false,
        listKey: queryKeys.admin.services,
        detailKey: queryKeys.admin.service,
        get: (id) => api.getAdminServiceDetail(id),
        create: (payload) => api.createAdminService(payload),
        update: (id, payload) => api.updateAdminService(id, payload),
        canCurate: true,
    },
    seller: {
        listHref: '/dashboard/services',
        listLabel: 'My services',
        needsReview: true,
        listKey: queryKeys.seller.services,
        detailKey: queryKeys.seller.service,
        get: (id) => api.getSellerServiceDetail(id),
        create: (payload) => api.createSellerService(payload),
        update: (id, payload) => api.updateSellerService(id, payload),
        canCurate: false,
    },
};

/** One service to edit. `scope` is 'admin' or 'seller'. */
export function useEditableService(scope, id) {
    const cfg = SERVICE_SCOPES[scope];
    return useQuery({
        queryKey: cfg.detailKey(id),
        queryFn: () => cfg.get(id),
        enabled: Boolean(id),
        // A 404 (deleted, or another seller's listing) won't change on retry: show "not found" at once.
        retry: (count, err) => err?.status !== 404 && count < 1,
    });
}

/** Category names for the picker (public list, so it works for sellers too). */
export function useServiceCategories() {
    return useQuery({
        queryKey: queryKeys.public.serviceCategories,
        queryFn: () => api.getServiceCategories(),
        select: (data) => toList(data).map((c) => c.name).filter(Boolean),
        staleTime: 10 * 60 * 1000,
    });
}

/** Create (no id) or update (id) a service. Refreshes the area's list and the public catalogue. */
export function useSaveService(scope) {
    const cfg = SERVICE_SCOPES[scope];
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, payload }) => (id ? cfg.update(id, payload) : cfg.create(payload)),
        onSuccess: (saved, { id }) => {
            if (scope === 'seller') {
                toast.success(
                    id
                        ? 'Saved. If you changed anything, an admin reviews it before it goes live.'
                        : 'Sent for review. An admin checks it before it goes live.',
                );
            } else {
                toast.success(id ? 'Service saved' : 'Service created');
            }
            qc.invalidateQueries({ queryKey: cfg.listKey });
            if (id) qc.invalidateQueries({ queryKey: cfg.detailKey(id) });
            qc.invalidateQueries({ queryKey: ['public', 'services'] });
            if (saved?.slug) qc.invalidateQueries({ queryKey: queryKeys.public.service(saved.slug) });
        },
    });
}

function useServiceImageUpload(upload) {
    return useMutation({
        mutationFn: async (file) => {
            const res = await upload(file);
            const url = res?.image_url || res?.abs_url || res?.url;
            if (!url) throw new Error('The server did not return an image URL.');
            return url;
        },
        onError: (err) => toast.error(uploadErrorMessage(err)),
    });
}

/** Upload hooks for ImageUrlField / GalleryField, one per area. */
export const useUploadAdminServiceImage = () => useServiceImageUpload((f) => api.uploadServiceImage(f));
export const useUploadSellerServiceImage = () => useServiceImageUpload((f) => api.uploadSellerServiceImage(f));
