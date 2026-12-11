'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import ComboboxFilter from '@/components/admin/filters/ComboboxFilter';
import { cn } from '@/lib/utils';

const ALL = '__all__';

/** Header cell that toggles sorting. Use as `header: ({ column }) => <SortHeader column={column}>Name</SortHeader>`. */
export function SortHeader({ column, children, className }) {
    const sorted = column.getIsSorted();
    const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
    return (
        <Button
            variant="ghost"
            size="sm"
            className={cn('-ml-2 h-8 px-2 font-medium', className)}
            onClick={() => column.toggleSorting(sorted === 'asc')}
            aria-label={`Sort by ${typeof children === 'string' ? children : column.id}`}
        >
            {children}
            <Icon className="size-3.5 text-muted-foreground" aria-hidden />
        </Button>
    );
}

const INTERACTIVE = 'a,button,input,select,textarea,label,[role=menuitem],[role=checkbox],[role=switch],[role=combobox]';

/**
 * A row click that should open the row: not a click on a control inside it, not one that bubbled
 * up from a portal (menus and dialogs opened from the row), and not the end of a text selection.
 */
export function isRowOpenClick(e) {
    if (!e.currentTarget.contains(e.target)) return false;
    if (e.target.closest(INTERACTIVE)) return false;
    return !window.getSelection?.()?.toString();
}

/** A table row that opens `href` when clicked (Ctrl/⌘-click: new tab). Only rendered when the table has `rowHref`. */
function LinkRow({ href, children }) {
    const router = useRouter();
    const onClick = (e) => {
        if (!isRowOpenClick(e)) return;
        if (e.metaKey || e.ctrlKey) window.open(href, '_blank', 'noopener');
        else router.push(href);
    };
    return (
        <TableRow onClick={onClick} className="cursor-pointer">
            {children}
        </TableRow>
    );
}

/**
 * Admin data table: client-side search, faceted filters, sorting and pagination (the admin API
 * isn't paginated). Built on @tanstack/react-table v8 + shadcn Table.
 *
 * - `searchKeys`: row fields the search box matches (case-insensitive substring).
 * - `filters` (or a single `filter`): [{ columnId, label, options: [{ value, label, hint? }], searchable? }]
 *   for exact-match filters. Give each column `filterFn: 'equalsString'`. `searchable` renders the
 *   searchable ComboboxFilter instead of a Select; `render({ value, onChange })` renders your own
 *   control (e.g. SellerFilter, which loads its own options).
 * - `rowHref(row)`: the whole row opens this page (Ctrl/⌘-click opens a new tab). Keep a real link in
 *   the row for keyboard users; clicks on controls inside the row are left alone.
 * - `empty`: rendered when there are no rows at all; `noResults` when filters hide every row.
 */
export default function DataTable({
    columns,
    data,
    isLoading = false,
    searchKeys = [],
    searchPlaceholder = 'Search…',
    filter,
    filters: filtersProp,
    rowHref,
    initialSorting = [],
    pageSize = 20,
    empty,
    noResults = 'Nothing matches these filters.',
    toolbar,
    getRowId,
}) {
    const [sorting, setSorting] = useState(initialSorting);
    const [globalFilter, setGlobalFilter] = useState('');
    const [columnFilters, setColumnFilters] = useState([]);
    const filters = filtersProp ?? (filter ? [filter] : []);

    // useReactTable() returns a mutable instance the React Compiler can't memoize, so the
    // compiler skips this component. That's expected: the table re-renders from its own state.
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: data ?? [],
        columns,
        getRowId,
        state: { sorting, globalFilter, columnFilters },
        onSortingChange: setSorting,
        onGlobalFilterChange: setGlobalFilter,
        onColumnFiltersChange: setColumnFilters,
        globalFilterFn: (row, _columnId, value) => {
            const q = String(value ?? '').trim().toLowerCase();
            if (!q) return true;
            return searchKeys.some((k) => String(row.original[k] ?? '').toLowerCase().includes(q));
        },
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: { pagination: { pageSize } },
        autoResetPageIndex: true,
    });

    const valueOf = (f) => table.getColumn(f.columnId)?.getFilterValue() ?? '';
    const setValueOf = (f) => (v) => table.getColumn(f.columnId)?.setFilterValue(v ? v : undefined);
    const rows = table.getRowModel().rows;
    const total = (data ?? []).length;
    const shown = table.getFilteredRowModel().rows.length;
    const { pageIndex } = table.getState().pagination;
    const pageCount = table.getPageCount();

    return (
        <div className="space-y-3">
            {(searchKeys.length > 0 || filters.length > 0 || toolbar) && (
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                    {searchKeys.length > 0 && (
                        <div className="relative w-full sm:max-w-xs">
                            <Search
                                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                                aria-hidden
                            />
                            <Input
                                type="search"
                                value={globalFilter}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                placeholder={searchPlaceholder}
                                aria-label={searchPlaceholder.replace(/…$/, '')}
                                className="h-9 pl-8"
                            />
                        </div>
                    )}
                    {filters.map((f) =>
                        f.render ? (
                            <div key={f.columnId}>{f.render({ value: valueOf(f), onChange: setValueOf(f) })}</div>
                        ) : f.searchable ? (
                            <ComboboxFilter
                                key={f.columnId}
                                label={f.label}
                                value={valueOf(f)}
                                onChange={setValueOf(f)}
                                options={f.options}
                            />
                        ) : (
                            <Select
                                key={f.columnId}
                                value={valueOf(f) || ALL}
                                onValueChange={(v) => setValueOf(f)(v === ALL ? '' : v)}
                            >
                                <SelectTrigger className="h-9 w-full cursor-pointer sm:w-44" aria-label={f.label}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL}>All {f.label.toLowerCase()}</SelectItem>
                                    {f.options.map((o) => (
                                        <SelectItem key={o.value} value={o.value}>
                                            {o.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ),
                    )}
                    {toolbar && <div className="flex items-center gap-2 sm:ml-auto">{toolbar}</div>}
                </div>
            )}

            <div className="overflow-hidden rounded-md border border-border bg-card">
                <Table className="text-sm">
                    <TableHeader>
                        {table.getHeaderGroups().map((hg) => (
                            <TableRow key={hg.id} className="hover:bg-transparent">
                                {hg.headers.map((h) => (
                                    <TableHead key={h.id} className={h.column.columnDef.meta?.className}>
                                        {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            Array.from({ length: 5 }, (_, i) => (
                                <TableRow key={i} className="hover:bg-transparent">
                                    <TableCell colSpan={columns.length}>
                                        <Skeleton className="h-6 w-full" />
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : rows.length === 0 ? (
                            <TableRow className="hover:bg-transparent">
                                <TableCell colSpan={columns.length} className="p-0">
                                    {total === 0 ? (
                                        empty
                                    ) : (
                                        <p className="py-10 text-center text-sm text-muted-foreground">{noResults}</p>
                                    )}
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map((row) => {
                                const cells = row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id} className={cell.column.columnDef.meta?.className}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ));
                                return rowHref ? (
                                    <LinkRow key={row.id} href={rowHref(row.original)}>
                                        {cells}
                                    </LinkRow>
                                ) : (
                                    <TableRow key={row.id}>{cells}</TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            {!isLoading && total > 0 && (
                <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                    <span aria-live="polite">
                        {shown === total ? `${total} total` : `${shown} of ${total}`}
                    </span>
                    {pageCount > 1 && (
                        <div className="flex items-center gap-2">
                            <span>
                                Page {pageIndex + 1} of {pageCount}
                            </span>
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-9"
                                onClick={() => table.previousPage()}
                                disabled={!table.getCanPreviousPage()}
                                aria-label="Previous page"
                            >
                                <ChevronLeft />
                            </Button>
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-9"
                                onClick={() => table.nextPage()}
                                disabled={!table.getCanNextPage()}
                                aria-label="Next page"
                            >
                                <ChevronRight />
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
