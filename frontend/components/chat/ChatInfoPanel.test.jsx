import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ChatInfoPanel, { formatLocalTime } from './ChatInfoPanel';

const stats = {
    team_timezone: 'Asia/Dhaka',
    joined_at: '2026-01-05T10:00:00Z',
    client: {
        id: 1,
        projects_created: 3,
        projects_completed: 2,
        active_orders: 1,
        total_spent_cents: 99900,
        timezone: 'Europe/London',
        country: 'United Kingdom',
    },
    seller: { id: 2, projects_completed: 5, active_orders: 2, earnings_cents: 250000, timezone: null },
};

const value = (label) => within(screen.getByTestId('chat-info-stats')).getByText(label).nextSibling;
const query = (data) => ({ data, isPending: false, isError: false });

describe('formatLocalTime', () => {
    const noonUtc = new Date(Date.UTC(2026, 11, 2, 12, 0));

    it('shows the time and UTC offset in the given zone', () => {
        expect(formatLocalTime(noonUtc, 'Asia/Dhaka')).toEqual({ time: 'Wed 18:00', offset: 'GMT+6' });
        expect(formatLocalTime(noonUtc, 'UTC').time).toBe('Wed 12:00');
    });

    it('returns null for no zone or an unknown one', () => {
        expect(formatLocalTime(noonUtc, null)).toBeNull();
        expect(formatLocalTime(noonUtc, 'Mars/Olympus')).toBeNull();
    });
});

describe('ChatInfoPanel', () => {
    it('client card: projects created, active orders, total spent, country', () => {
        render(<ChatInfoPanel variant="client" person={{ name: 'Ada Lovelace' }} query={query(stats)} />);
        expect(value('Projects created')).toHaveTextContent('3');
        expect(value('Active orders')).toHaveTextContent('1');
        expect(value('Total spent')).toHaveTextContent('$999.00');
        expect(value('Country')).toHaveTextContent('United Kingdom');
        expect(value('Local time')).toHaveTextContent(/GMT/);
        expect(value('Joined')).toHaveTextContent('5 Jan 2026');
    });

    it('seller card: completed, earnings, and "Not set" for a missing timezone', () => {
        render(<ChatInfoPanel variant="seller" person={{ name: 'Linus' }} query={query(stats)} />);
        expect(value('Projects completed')).toHaveTextContent('5');
        expect(value('Earnings')).toHaveTextContent('$2,500.00');
        expect(value('Local time')).toHaveTextContent('Not set');
    });

    it('team card for a client: their totals and the team time', () => {
        render(<ChatInfoPanel variant="team" role="client" person={{ name: 'Dr.Python team' }} query={query(stats)} />);
        expect(value('Team local time')).toHaveTextContent('GMT+6');
        expect(value('Projects completed')).toHaveTextContent('2');
        expect(value('Paid to date')).toHaveTextContent('$999.00');
        expect(screen.queryByText('Your earnings')).not.toBeInTheDocument();
    });

    it('team card for a seller shows their earnings', () => {
        render(<ChatInfoPanel variant="team" role="seller" person={{ name: 'Dr.Python team' }} query={query(stats)} />);
        expect(value('Your earnings')).toHaveTextContent('$2,500.00');
        expect(value('Projects completed')).toHaveTextContent('5');
    });

    it('says so when there is no history for this side', () => {
        render(
            <ChatInfoPanel variant="seller" person={{ name: 'Ada' }} query={query({ ...stats, seller: null })} />,
        );
        expect(screen.getByText('No project history yet.')).toBeInTheDocument();
    });

    it('shows a retry when the stats fail', () => {
        render(
            <ChatInfoPanel
                variant="client"
                person={{ name: 'Ada' }}
                query={{ isPending: false, isError: true, refetch: () => {} }}
            />,
        );
        expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    });
});
