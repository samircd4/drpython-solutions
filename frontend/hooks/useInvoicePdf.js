'use client';

import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const FETCHERS = {
    client: (id) => api.getClientInvoicePdf(id),
    admin: (id) => api.getAdminInvoicePdf(id),
};

/**
 * An invoice's PDF as a Blob plus an object URL for an <iframe> or a download link.
 * `scope` is 'client' (GET /client/invoices/{id}/pdf/) or 'admin' (GET /admin/invoices/{id}/pdf/).
 * Fetched with the normal Bearer header; never cached past the dialog (gcTime 0), and the
 * object URL is revoked when it changes or the dialog closes.
 */
export function useInvoicePdf(scope, invoiceId, enabled = true) {
    const query = useQuery({
        queryKey: queryKeys.invoicePdf(scope, invoiceId),
        queryFn: () => FETCHERS[scope](invoiceId),
        enabled: enabled && invoiceId != null,
        staleTime: 0,
        gcTime: 0,
        retry: false,
    });
    const blob = enabled ? query.data : null;
    const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
    useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

    return { ...query, url };
}
