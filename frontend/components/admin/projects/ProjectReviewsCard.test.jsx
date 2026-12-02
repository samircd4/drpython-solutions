import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAdmin } from '@/test/admin-utils';
import ProjectReviewsCard from './ProjectReviewsCard';

const clientReview = {
    rating_communication: 5,
    rating_quality: 4,
    rating_timeliness: 3,
    average_rating: 4,
    comment: 'Great work',
    accept_portfolio_image: true,
    created_at: '2026-11-01T00:00:00Z',
};

describe('ProjectReviewsCard', () => {
    beforeEach(() => window.localStorage.clear());

    it('shows the client review and explains when the seller can review', async () => {
        renderAdmin(<ProjectReviewsCard project={{ status: 'completed', client_review: clientReview, seller_review: null }} />);
        expect(screen.getByText('“Great work”')).toBeInTheDocument();
        expect(screen.getByText('Portfolio use: allowed')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('tab', { name: 'Seller review' }));
        expect(screen.getByText('The assigned seller can review the client now.')).toBeInTheDocument();
    });

    it('says the client can review only after completion', () => {
        renderAdmin(<ProjectReviewsCard project={{ status: 'active', client_review: null, seller_review: null }} />);
        expect(screen.getByText('The client can review once the project is completed.')).toBeInTheDocument();
    });

    it('collapses and remembers it', async () => {
        renderAdmin(<ProjectReviewsCard project={{ status: 'active', client_review: null, seller_review: null }} />);
        await userEvent.click(screen.getByRole('button', { name: 'Collapse Reviews' }));
        expect(screen.queryByRole('tab', { name: 'Client review' })).not.toBeInTheDocument();
        expect(window.localStorage.getItem('admin_project_section_reviews')).toBe('closed');
        expect(screen.getByRole('button', { name: 'Expand Reviews' })).toHaveAttribute('aria-expanded', 'false');
    });
});
