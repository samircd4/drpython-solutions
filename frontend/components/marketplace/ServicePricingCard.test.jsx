import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ServicePricingCard from './ServicePricingCard';

vi.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: undefined }) }));

const tiers = [
    { key: 'basic', title: 'Basic', price: 100, delivery: '3 days', desc: '', revisions: 1, features: ['One scraper'] },
    { key: 'standard', title: 'Standard', price: 250, delivery: '5 days', desc: '', revisions: 2, features: ['Three scrapers'] },
];

function Controlled({ items = tiers, onOrder = () => {}, sellerRef }) {
    const [active, setActive] = useState(items[0].key);
    return <ServicePricingCard tiers={items} activeKey={active} onTierChange={setActive} onOrder={onOrder} sellerRef={sellerRef} />;
}

describe('ServicePricingCard', () => {
    it('"Ask a question first" opens the seller conversation (through sign-in), else Contact', () => {
        const { unmount } = render(<Controlled sellerRef="SLR-001" />);
        expect(screen.getByRole('link', { name: /Ask a question first/ })).toHaveAttribute(
            'href',
            '/login?from=%2Fdashboard%2Fcomms%3Fseller%3DSLR-001',
        );
        unmount();
        render(<Controlled />);
        expect(screen.getByRole('link', { name: /Ask a question first/ })).toHaveAttribute('href', '/contact');
    });

    it('renders the tier details as the panel the active tab controls', () => {
        render(<Controlled />);
        const tab = screen.getByRole('tab', { name: 'basic' });
        const panel = screen.getByRole('tabpanel');
        // Lighthouse flagged aria-controls pointing at a missing id (phase 5b).
        expect(tab).toHaveAttribute('aria-controls', panel.id);
        expect(panel).toHaveTextContent('One scraper');
    });

    it('switches tiers and orders the selected one', async () => {
        const user = userEvent.setup();
        const onOrder = vi.fn();
        render(<Controlled onOrder={onOrder} />);
        await user.click(screen.getByRole('tab', { name: 'standard' }));
        const panel = screen.getByRole('tabpanel');
        expect(screen.getByRole('tab', { name: 'standard' })).toHaveAttribute('aria-controls', panel.id);
        expect(panel).toHaveTextContent('Three scrapers');
        await user.click(screen.getByRole('button', { name: /Continue/ }));
        expect(onOrder).toHaveBeenCalledTimes(1);
    });

    it('shows a single tier without tabs', () => {
        render(<Controlled items={[tiers[0]]} />);
        expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
        expect(screen.getByText('One scraper')).toBeInTheDocument();
    });

    it('asks for a quote when there are no tiers', () => {
        render(<ServicePricingCard tiers={[]} activeKey={null} onTierChange={() => {}} onOrder={() => {}} />);
        expect(screen.getByRole('link', { name: 'Request a quote' })).toHaveAttribute('href', '/start-project');
    });
});
