import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DataTable, { SortHeader } from './DataTable';
import StatusBadge, { toneFor } from './StatusBadge';

const rows = Array.from({ length: 25 }, (_, i) => ({
    id: i + 1,
    name: `Client ${String(i + 1).padStart(2, '0')}`,
    status: i % 2 ? 'Paid' : 'Draft',
}));
const columns = [
    { accessorKey: 'name', header: ({ column }) => <SortHeader column={column}>Name</SortHeader> },
    { accessorKey: 'status', header: 'Status', filterFn: 'equalsString' },
];

function renderTable(props) {
    return render(
        <DataTable
            columns={columns}
            data={rows}
            searchKeys={['name']}
            searchPlaceholder="Search clients…"
            pageSize={10}
            empty={<p>Nothing yet</p>}
            {...props}
        />,
    );
}
const bodyRows = () => screen.getAllByRole('row').slice(1);

describe('DataTable', () => {
    it('paginates', async () => {
        renderTable();
        expect(bodyRows()).toHaveLength(10);
        expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
        expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
        expect(within(bodyRows()[0]).getByText('Client 11')).toBeInTheDocument();
    });

    it('searches the given keys', async () => {
        renderTable();
        await userEvent.type(screen.getByRole('searchbox', { name: 'Search clients' }), 'client 07');
        expect(bodyRows()).toHaveLength(1);
        expect(screen.getByText('1 of 25')).toBeInTheDocument();
        await userEvent.clear(screen.getByRole('searchbox'));
        await userEvent.type(screen.getByRole('searchbox'), 'nobody');
        expect(screen.getByText('Nothing matches these filters.')).toBeInTheDocument();
    });

    it('sorts by a column', async () => {
        renderTable();
        await userEvent.click(screen.getByRole('button', { name: 'Sort by Name' }));
        await userEvent.click(screen.getByRole('button', { name: 'Sort by Name' }));
        expect(within(bodyRows()[0]).getByText('Client 25')).toBeInTheDocument();
    });

    it('shows the empty state and loading rows', () => {
        const { rerender } = renderTable({ data: [] });
        expect(screen.getByText('Nothing yet')).toBeInTheDocument();
        rerender(<DataTable columns={columns} data={undefined} isLoading />);
        expect(bodyRows()).toHaveLength(5);
    });
});

describe('StatusBadge', () => {
    it('maps statuses to the 06-design tones', () => {
        expect(toneFor('Paid')).toBe('success');
        expect(toneFor('Quote Sent')).toBe('pending');
        expect(toneFor('declined')).toBe('danger');
        expect(toneFor('Draft')).toBe('neutral');
        expect(toneFor('something else')).toBe('neutral');
    });

    it('renders the label with underscores as spaces', () => {
        render(<StatusBadge status="on_hold" />);
        expect(screen.getByText('on hold')).toHaveAttribute('data-tone', 'pending');
    });
});
