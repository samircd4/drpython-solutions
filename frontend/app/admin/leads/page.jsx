'use client';

import { useMemo, useState } from 'react';
import { ArrowUpRight, Eye, Loader2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import StatusBadge from '@/components/admin/StatusBadge';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import { timeAgo } from '@/lib/time-ago';
import { LEAD_STATUSES, useAdminLeads, useConvertLead, useUpdateLeadStatus } from '@/hooks/useAdminLeads';

function LeadSheet({ lead, onOpenChange }) {
    const updateStatus = useUpdateLeadStatus();
    const convert = useConvertLead();
    const converted = lead?.status === 'Converted';

    return (
        <Sheet open={Boolean(lead)} onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-0 sm:max-w-lg">
                {lead && (
                    <>
                        <SheetHeader className="border-b border-border">
                            <SheetTitle>{lead.title || 'Lead'}</SheetTitle>
                            <SheetDescription>
                                <span className="font-mono">{lead.id}</span> · {timeAgo(lead.created_at)}
                            </SheetDescription>
                        </SheetHeader>
                        <div className="flex-1 space-y-5 overflow-y-auto p-4">
                            <dl className="grid grid-cols-2 gap-3 text-sm">
                                {[
                                    ['Client', lead.client_name || '—'],
                                    ['Email', lead.client_email || '—'],
                                    ['Budget', lead.estimated_budget || '—'],
                                    ['Status', <StatusBadge key="s" status={lead.status} />],
                                ].map(([label, value]) => (
                                    <div key={label} className="min-w-0 rounded-md border border-border p-2.5">
                                        <dt className="text-xs text-muted-foreground">{label}</dt>
                                        <dd className="mt-0.5 break-words text-foreground">{value}</dd>
                                    </div>
                                ))}
                            </dl>
                            <div>
                                <h3 className="mb-1.5 text-sm font-medium text-foreground">Brief</h3>
                                <p className="text-sm whitespace-pre-line text-muted-foreground">
                                    {lead.description || 'No description.'}
                                </p>
                            </div>
                            {!converted && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="lead-status">Status</Label>
                                    <Select
                                        value={lead.status}
                                        onValueChange={(status) => updateStatus.mutate({ id: lead.id, status })}
                                        disabled={updateStatus.isPending}
                                    >
                                        <SelectTrigger id="lead-status" className="h-9 w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {LEAD_STATUSES.filter((s) => s !== 'Converted').map((s) => (
                                                <SelectItem key={s} value={s}>
                                                    {s}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                        <SheetFooter className="border-t border-border">
                            {converted ? (
                                <p className="text-center text-sm text-muted-foreground">
                                    This lead is already a project.
                                </p>
                            ) : (
                                <Button
                                    onClick={() => convert.mutate(lead.id, { onSuccess: () => onOpenChange(false) })}
                                    disabled={convert.isPending}
                                >
                                    {convert.isPending ? <Loader2 className="animate-spin" /> : <ArrowUpRight />}
                                    Convert to project
                                </Button>
                            )}
                        </SheetFooter>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}

export default function LeadsPage() {
    const { data: leads, isPending, isError, error, refetch } = useAdminLeads();
    const [selectedId, setSelectedId] = useState(null);
    // Read the open lead from the cache so a status change shows immediately after refetch.
    const selected = leads?.find((l) => l.id === selectedId) ?? null;

    const columns = useMemo(
        () => [
            {
                accessorKey: 'client_name',
                header: ({ column }) => <SortHeader column={column}>Lead</SortHeader>,
                cell: ({ row }) => (
                    <div className="min-w-0">
                        <div className="font-medium text-foreground">{row.original.client_name || '—'}</div>
                        <div className="text-xs text-muted-foreground">
                            <span className="font-mono">{row.original.id}</span> · {row.original.client_email}
                        </div>
                    </div>
                ),
            },
            {
                accessorKey: 'title',
                header: 'Type',
                meta: { className: 'min-w-48 whitespace-normal' },
                cell: ({ getValue }) => getValue() || '—',
            },
            {
                accessorKey: 'estimated_budget',
                header: 'Budget',
                cell: ({ getValue }) => getValue() || '—',
                meta: { className: 'hidden md:table-cell' },
            },
            {
                accessorKey: 'created_at',
                header: ({ column }) => <SortHeader column={column}>Submitted</SortHeader>,
                cell: ({ getValue }) => <span className="text-muted-foreground">{timeAgo(getValue())}</span>,
                meta: { className: 'hidden sm:table-cell' },
            },
            {
                accessorKey: 'status',
                header: 'Status',
                filterFn: 'equalsString',
                cell: ({ getValue }) => <StatusBadge status={getValue()} />,
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => (
                    <RowActions label={`Actions for lead ${row.original.id}`}>
                        <DropdownMenuItem onSelect={() => setSelectedId(row.original.id)}>
                            <Eye />
                            View details
                        </DropdownMenuItem>
                    </RowActions>
                ),
            },
        ],
        [],
    );

    return (
        <div className="space-y-4">
            <PageHeader title="Leads" description="Triage incoming briefs and convert them to projects." />
            {isError ? (
                <ErrorState title="Could not load leads" error={error} onRetry={refetch} />
            ) : (
                <DataTable
                    columns={columns}
                    data={leads}
                    isLoading={isPending}
                    searchKeys={['client_name', 'client_email', 'title', 'id']}
                    searchPlaceholder="Search leads…"
                    filter={{
                        columnId: 'status',
                        label: 'Statuses',
                        options: LEAD_STATUSES.map((s) => ({ value: s, label: s })),
                    }}
                    initialSorting={[{ id: 'created_at', desc: true }]}
                    empty={
                        <EmptyState
                            icon={Zap}
                            title="No leads yet"
                            description="Briefs from the contact form and start-project wizard land here."
                        />
                    }
                    getRowId={(row) => String(row.id)}
                />
            )}
            <LeadSheet lead={selected} onOpenChange={(open) => !open && setSelectedId(null)} />
        </div>
    );
}
