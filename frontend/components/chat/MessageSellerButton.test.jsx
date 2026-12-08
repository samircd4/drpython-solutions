import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MessageSellerButton from './MessageSellerButton';

let me;
vi.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: me }) }));

describe('MessageSellerButton', () => {
    beforeEach(() => {
        me = undefined;
    });

    it('gives visitors the fallback (the Contact form)', () => {
        render(<MessageSellerButton sellerRef="ana" fallback={<span>Contact Ana</span>} />);
        expect(screen.getByText('Contact Ana')).toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('sends a signed-in member to the conversation', () => {
        me = { id: 2, is_staff: false, seller_profile: null };
        render(<MessageSellerButton sellerRef="SLR-001" fallback={<span>Contact</span>} />);
        expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute('href', '/dashboard/comms?seller=SLR-001');
        expect(screen.queryByText('Contact')).not.toBeInTheDocument();
    });

    it('shows nothing to staff or to the seller themselves', () => {
        me = { id: 1, is_staff: true };
        const { container, rerender } = render(<MessageSellerButton sellerRef="ana" fallback={<span>Contact</span>} />);
        expect(container).toBeEmptyDOMElement();
        me = { id: 3, is_staff: false, seller_profile: { id: 'SLR-009', slug: 'ana' } };
        rerender(<MessageSellerButton sellerRef="ana" fallback={<span>Contact</span>} />);
        expect(container).toBeEmptyDOMElement();
    });
});
