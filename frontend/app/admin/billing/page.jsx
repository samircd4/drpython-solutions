'use client';

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Eye, FileCheck2, FileText, Landmark, Plus, Printer, RotateCw, Send, Trash2, XCircle } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import StatusBadge from '@/components/admin/StatusBadge';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import CreateInvoiceDialog from '@/components/admin/billing/CreateInvoiceDialog';
import InvoiceSheet from '@/components/admin/billing/InvoiceSheet';
import ProposalDialog from '@/components/admin/billing/ProposalDialog';
import {
    useAdminInvoices,
    useAdminPayments,
    useAdminProposals,
    useBillingStats,
    useDeleteInvoice,
    useInvoiceAction,
    useSendProposal,
} from '@/hooks/useAdminBilling';
import { formatCents } from '@/lib/schemas/billing';
import { queryKeys } from '@/lib/query-keys';

const opts = (...values) => values.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));

/**
 * The print page authenticates with ?token= because it opens in a new tab without our
 * headers (backend/apps/users/authentication.py). Known follow-up: move to a blob download.
 */
function printInvoice(inv) {
    const t = window.localStorage.getItem('access_token') || '';
    const q = t ? `?token=${encodeURIComponent(t)}` : '';
    window.open(`${API_BASE_URL}/admin/projects/${inv.project}/invoices/${inv.id}/print/${q}`, '_blank', 'noopener,noreferrer');
}

const projectClientCell = ({ row }) => (
    <div className="min-w-0">
        <div className="truncate text-foreground">{row.original.project_title || '—'}</div>
        <div className="text-xs text-muted-foreground">{row.original.client_name || '—'}</div>
    </div>
);

function StatCards() {
    const { data: stats, isPending } = useBillingStats();
    const cards = [
        ['Collected', stats?.total_collected_cents, 'Paid invoices', Landmark],
        ['Outstanding', stats?.total_outstanding_cents, 'Draft and sent invoices', Clock],
        ['Pending payments', stats?.total_pending_cents, 'Stripe checkouts in progress', FileText],
    ];
    return (
        <div className="grid gap-4 sm:grid-cols-3">
            {cards.map(([label, cents, hint, Icon]) => (
                <Card key={label} className="gap-1 py-4">
                    <CardHeader className="px-4">
                        <CardDescription className="flex items-center justify-between">
                            {label}
                            <Icon className="size-4 text-muted-foreground" aria-hidden />
                        </CardDescription>
                        <CardTitle className="text-xl tabular-nums">
                            {isPending ? <Skeleton className="h-7 w-24" /> : formatCents(cents)}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground">{hint}</p>
                    </CardHeader>
                </Card>
            ))}
        </div>
    );
}

function InvoicesTab({ onOpen, onDelete }) {
    const { data, isPending, isError, error, refetch } = useAdminInvoices();
    const action = useInvoiceAction();
    const columns = useMemo(
        () => [
            {
                accessorKey: 'number',
                header: ({ column }) => <SortHeader column={column}>Invoice</SortHeader>,
                cell: ({ row }) => (
                    <button
                        type="button"
                        onClick={() => onOpen(row.original.id)}
                        className="font-mono font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                        {row.original.number || `INV-${row.original.id}`}
                    </button>
                ),
            },
            { id: 'project', header: 'Project and client', cell: projectClientCell },
            {
                accessorKey: 'due_date',
                header: ({ column }) => <SortHeader column={column}>Due</SortHeader>,
                meta: { className: 'hidden md:table-cell' },
                cell: ({ getValue }) => <span className="text-muted-foreground">{getValue() || '—'}</span>,
            },
            {
                accessorKey: 'amount_total_cents',
                header: ({ column }) => <SortHeader column={column}>Amount</SortHeader>,
                cell: ({ getValue }) => <span className="tabular-nums">{formatCents(getValue())}</span>,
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
                cell: ({ row }) => {
                    const inv = row.original;
                    return (
                        <RowActions label={`Actions for invoice ${inv.number || inv.id}`}>
                            <DropdownMenuItem onSelect={() => onOpen(inv.id)}>
                                <Eye />
                                View and edit
                            </DropdownMenuItem>
                            {inv.status === 'draft' && (
                                <DropdownMenuItem onSelect={() => action.mutate({ action: 'send', id: inv.id })}>
                                    <Send />
                                    Send to client
                                </DropdownMenuItem>
                            )}
                            {inv.status === 'sent' && (
                                <DropdownMenuItem onSelect={() => action.mutate({ action: 'markPaid', id: inv.id })}>
                                    <CheckCircle2 />
                                    Mark paid
                                </DropdownMenuItem>
                            )}
                            {inv.status === 'paid' && (
                                <DropdownMenuItem onSelect={() => action.mutate({ action: 'markUnpaid', id: inv.id })}>
                                    <XCircle />
                                    Mark unpaid
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onSelect={() => printInvoice(inv)}>
                                <Printer />
                                Print / PDF
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(inv)}>
                                <Trash2 />
                                Delete
                            </DropdownMenuItem>
                        </RowActions>
                    );
                },
            },
        ],
        [action, onOpen, onDelete],
    );

    if (isError) return <ErrorState title="Could not load invoices" error={error} onRetry={refetch} />;
    return (
        <DataTable
            columns={columns}
            data={data}
            isLoading={isPending}
            searchKeys={['number', 'project_title', 'client_name']}
            searchPlaceholder="Search invoices…"
            filter={{ columnId: 'status', label: 'Statuses', options: opts('draft', 'sent', 'paid', 'void') }}
            initialSorting={[{ id: 'number', desc: true }]}
            empty={<EmptyState icon={FileText} title="No invoices yet" description="Create one with New invoice." />}
            getRowId={(r) => String(r.id)}
        />
    );
}

function ProposalsTab({ onOpen }) {
    const { data, isPending, isError, error, refetch } = useAdminProposals();
    const send = useSendProposal();
    const columns = useMemo(
        () => [
            {
                accessorKey: 'title',
                header: ({ column }) => <SortHeader column={column}>Proposal</SortHeader>,
                cell: ({ row }) => (
                    <button
                        type="button"
                        onClick={() => onOpen(row.original.id)}
                        className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                        {row.original.title || `Proposal ${row.original.id}`}
                    </button>
                ),
            },
            { id: 'project', header: 'Project and client', cell: projectClientCell },
            {
                accessorKey: 'sent_at',
                header: ({ column }) => <SortHeader column={column}>Sent</SortHeader>,
                meta: { className: 'hidden md:table-cell' },
                cell: ({ getValue }) => (
                    <span className="text-muted-foreground">{getValue() ? new Date(getValue()).toLocaleDateString() : '—'}</span>
                ),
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
                    <RowActions label={`Actions for proposal ${row.original.title || row.original.id}`}>
                        <DropdownMenuItem onSelect={() => onOpen(row.original.id)}>
                            <Eye />
                            Preview
                        </DropdownMenuItem>
                        {row.original.status === 'draft' && (
                            <DropdownMenuItem onSelect={() => send.mutate(row.original.id)}>
                                <Send />
                                Send to client
                            </DropdownMenuItem>
                        )}
                    </RowActions>
                ),
            },
        ],
        [onOpen, send],
    );

    if (isError) return <ErrorState title="Could not load proposals" error={error} onRetry={refetch} />;
    return (
        <DataTable
            columns={columns}
            data={data}
            isLoading={isPending}
            searchKeys={['title', 'project_title', 'client_name']}
            searchPlaceholder="Search proposals…"
            filter={{ columnId: 'status', label: 'Statuses', options: opts('draft', 'sent', 'accepted', 'rejected') }}
            empty={
                <EmptyState
                    icon={FileCheck2}
                    title="No proposals yet"
                    description="Proposals are written from a project's billing panel."
                />
            }
            getRowId={(r) => String(r.id)}
        />
    );
}

function PaymentsTab() {
    const { data, isPending, isError, error, refetch } = useAdminPayments();
    const columns = useMemo(
        () => [
            {
                accessorKey: 'invoice_number',
                header: ({ column }) => <SortHeader column={column}>Invoice</SortHeader>,
                cell: ({ row }) => (
                    <div className="min-w-0">
                        <div className="font-mono text-foreground">{row.original.invoice_number || `INV-${row.original.invoice}`}</div>
                        <div className="max-w-48 truncate font-mono text-xs text-muted-foreground" title={row.original.provider_id}>
                            {row.original.provider_id || row.original.id}
                        </div>
                    </div>
                ),
            },
            { id: 'project', header: 'Project and client', cell: projectClientCell },
            {
                accessorKey: 'amount_cents',
                header: ({ column }) => <SortHeader column={column}>Amount</SortHeader>,
                cell: ({ getValue }) => <span className="tabular-nums">{formatCents(getValue())}</span>,
            },
            {
                accessorKey: 'status',
                header: 'Status',
                filterFn: 'equalsString',
                cell: ({ getValue }) => <StatusBadge status={getValue()} />,
            },
            {
                accessorKey: 'created_at',
                header: ({ column }) => <SortHeader column={column}>Logged</SortHeader>,
                meta: { className: 'hidden md:table-cell' },
                cell: ({ getValue }) => (
                    <span className="text-muted-foreground">{getValue() ? new Date(getValue()).toLocaleString() : '—'}</span>
                ),
            },
        ],
        [],
    );

    if (isError) return <ErrorState title="Could not load payments" error={error} onRetry={refetch} />;
    return (
        <DataTable
            columns={columns}
            data={data}
            isLoading={isPending}
            searchKeys={['invoice_number', 'project_title', 'client_name', 'provider_id']}
            searchPlaceholder="Search payments…"
            filter={{ columnId: 'status', label: 'Statuses', options: opts('pending', 'succeeded', 'failed', 'refunded') }}
            initialSorting={[{ id: 'created_at', desc: true }]}
            empty={<EmptyState icon={Landmark} title="No payments yet" description="Stripe payments and invoices marked paid show here." />}
            getRowId={(r) => String(r.id)}
        />
    );
}

export default function AdminBillingPage() {
    const invoices = useAdminInvoices();
    const proposals = useAdminProposals();
    const del = useDeleteInvoice();
    const [creating, setCreating] = useState(false);
    const [invoiceId, setInvoiceId] = useState(null);
    const [proposalId, setProposalId] = useState(null);
    const [toDelete, setToDelete] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    // Detail views read from the list cache so they update after every refetch.
    const openInvoice = invoices.data?.find((i) => i.id === invoiceId) ?? null;
    const openProposal = proposals.data?.find((p) => p.id === proposalId) ?? null;

    const queryClient = useQueryClient();
    async function refreshAll() {
        setRefreshing(true);
        // Stats, invoices, proposals and payments share the ['admin', 'billing'] prefix.
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.billing.all });
        setRefreshing(false);
    }

    return (
        <div className="space-y-4">
            <PageHeader
                title="Billing"
                description="Invoices, proposals and payments across every project."
                actions={
                    <>
                        <Button variant="outline" className="h-9" onClick={refreshAll} disabled={refreshing}>
                            <RotateCw className={refreshing ? 'animate-spin' : undefined} />
                            Refresh
                        </Button>
                        <Button className="h-9" onClick={() => setCreating(true)}>
                            <Plus />
                            New invoice
                        </Button>
                    </>
                }
            />
            <StatCards />
            <Tabs defaultValue="invoices">
                <TabsList>
                    <TabsTrigger value="invoices">Invoices</TabsTrigger>
                    <TabsTrigger value="proposals">Proposals</TabsTrigger>
                    <TabsTrigger value="payments">Payments</TabsTrigger>
                </TabsList>
                <TabsContent value="invoices" className="pt-2">
                    <InvoicesTab onOpen={setInvoiceId} onDelete={setToDelete} />
                </TabsContent>
                <TabsContent value="proposals" className="pt-2">
                    <ProposalsTab onOpen={setProposalId} />
                </TabsContent>
                <TabsContent value="payments" className="pt-2">
                    <PaymentsTab />
                </TabsContent>
            </Tabs>

            <CreateInvoiceDialog open={creating} onOpenChange={setCreating} />
            <InvoiceSheet invoice={openInvoice} onOpenChange={(o) => !o && setInvoiceId(null)} onPrint={printInvoice} />
            <ProposalDialog proposal={openProposal} onOpenChange={(o) => !o && setProposalId(null)} />
            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(o) => !o && setToDelete(null)}
                title={`Delete invoice ${toDelete?.number || toDelete?.id || ''}?`}
                description={
                    toDelete
                        ? `${formatCents(toDelete.amount_total_cents)} for "${toDelete.project_title || 'this project'}" is removed for good, with its line items. This can't be undone.`
                        : undefined
                }
                confirmLabel="Delete invoice"
                pending={del.isPending}
                onConfirm={() =>
                    del.mutate(toDelete, {
                        onSuccess: () => {
                            if (invoiceId === toDelete.id) setInvoiceId(null);
                            setToDelete(null);
                        },
                    })
                }
            />
        </div>
    );
}
