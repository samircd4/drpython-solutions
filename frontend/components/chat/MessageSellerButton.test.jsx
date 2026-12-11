import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MessageSellerButton from './MessageSellerButton';

let me;
vi.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: me }) }));

describe('MessageSellerButton', () => {
    beforeEach(() => {
        me = undefined;
    });

    it('sends visitors to sign in, then back to the conversation, with the extra beside it', () => {
        render(<MessageSellerButton sellerRef="ana" visitorExtra={<span>Contact Ana</span>} />);
        expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute(
            'href',
            '/login?from=%2Fdashboard%2Fcomms%3Fseller%3Dana',
        );
        expect(screen.getByText('Contact Ana')).toBeInTheDocument();
    });

    it('sends a signed-in member to the conversation', () => {
        me = { id: 2, is_staff: false, seller_profile: null };
        render(<MessageSellerButton sellerRef="SLR-001" visitorExtra={<span>Contact</span>} />);
        expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute('href', '/dashboard/comms?seller=SLR-001');
        expect(screen.queryByText('Contact')).not.toBeInTheDocument();
    });

    it('shows nothing without a seller, to staff, or to the seller themselves', () => {
        const { container, rerender } = render(<MessageSellerButton sellerRef={null} />);
        expect(container).toBeEmptyDOMElement();
        me = { id: 1, is_staff: true };
        rerender(<MessageSellerButton sellerRef="ana" />);
        expect(container).toBeEmptyDOMElement();
        me = { id: 3, is_staff: false, seller_profile: { id: 'SLR-009', slug: 'ana' } };
        rerender(<MessageSellerButton sellerRef="ana" />);
        expect(container).toBeEmptyDOMElement();
    });
});
