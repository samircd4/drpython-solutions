'use client';

import { useMemo } from 'react';
import ComboboxFilter from '@/components/admin/filters/ComboboxFilter';
import { useAdminClients } from '@/hooks/useAdminClients';
import { useAdminSellers } from '@/hooks/useAdminSellers';

export const sellerLabel = (s) => s.display_name || s.full_name || s.username || s.id;
export const clientLabel = (c) => c.full_name || c.company_name || c.username || c.id;

/**
 * Searchable seller filter. `valueKey` picks the identifier the table filters on:
 * 'user_id' (a project's assigned_to), 'id' (the SLR- profile id) or 'username' (a CMS author).
 */
export function SellerFilter({ value, onChange, valueKey = 'user_id', className }) {
    const sellers = useAdminSellers();
    const options = useMemo(
        () =>
            (sellers.data ?? [])
                .filter((s) => s[valueKey] != null)
                .map((s) => ({ value: String(s[valueKey]), label: sellerLabel(s), hint: s.id }))
                .sort((a, b) => a.label.localeCompare(b.label)),
        [sellers.data, valueKey],
    );
    return (
        <ComboboxFilter
            label="Sellers"
            value={value}
            onChange={onChange}
            options={options}
            isLoading={sellers.isPending}
            className={className}
        />
    );
}

/** Searchable client filter; `valueKey` 'id' (the CLT- profile id, the projects API `client` filter) or 'user_id'. */
export function ClientFilter({ value, onChange, valueKey = 'id', className }) {
    const clients = useAdminClients();
    const options = useMemo(
        () =>
            (clients.data ?? [])
                .filter((c) => c[valueKey] != null)
                .map((c) => ({ value: String(c[valueKey]), label: clientLabel(c), hint: c.id }))
                .sort((a, b) => a.label.localeCompare(b.label)),
        [clients.data, valueKey],
    );
    return (
        <ComboboxFilter
            label="Clients"
            value={value}
            onChange={onChange}
            options={options}
            isLoading={clients.isPending}
            className={className}
        />
    );
}
