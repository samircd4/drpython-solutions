'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

const EMPTY = [];

// The list endpoints are compact, and the dashboard shows files and milestones, so each project's
// detail is loaded too. A detail that fails keeps the list row with empty collections.
async function loadProjects(role) {
    const isSeller = role === 'seller';
    const list = toList(isSeller ? await api.getSellerProjects() : await api.getClientProjects());
    return Promise.all(
        list.map(async (p) => {
            try {
                return isSeller ? await api.getSellerProjectDetail(p.id) : await api.getClientProjectDetail(p.id);
            } catch {
                return { ...p, tags: [], milestones: [], files: [], activities: [] };
            }
        }),
    );
}

/** The signed-in user's projects for the active dashboard role ('buyer' | 'seller'), with detail. */
export function useDashboardProjects(role, { enabled = true } = {}) {
    const isSeller = role === 'seller';
    const query = useQuery({
        queryKey: isSeller ? queryKeys.seller.projects : queryKeys.client.projects,
        queryFn: () => loadProjects(role),
        enabled,
    });
    return { ...query, projects: query.data ?? EMPTY };
}

/** Every project file, tagged with its project, for the vault. */
export function vaultFilesOf(projects) {
    return projects.flatMap((p) =>
        (p.files || []).map((f) => ({ ...f, projectName: p.title, projectId: p.id })),
    );
}

/** Header numbers on the projects tab. `value` is a decimal string from the API. */
export function projectStats(projects) {
    return {
        totalInvestment: projects.reduce((sum, p) => sum + Number(p.value || 0), 0),
        activeProjectsCount: projects.filter((p) => p.stage !== 'Complete').length,
        deliverablesCount: vaultFilesOf(projects).length,
    };
}
