import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import AdminReviewsPage from './page';

vi.mock('@/lib/api', () => ({ api: { getAdminReviews: vi.fn(), deleteAdminReview: vi.fn() }, getFullAvatarUrl: (u) => u }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const review = {
    id: 'proj_1',
    client_name: 'Bruce',
    project_title: 'Telemetry',
    rating_communication: 5,
    rating_quality: 4,
    rating_timeliness: 3,
    comment: 'Great work',
    created_at: '2026-11-01T00:00:00Z',
};

describe('admin reviews', () => {
    beforeEach(() => vi.clearAllMocks());

    it('shows averages and deletes after confirmation', async () => {
        api.getAdminReviews.mockResolvedValueOnce([review]).mockResolvedValue([]);
        api.deleteAdminReview.mockResolvedValue({});
        renderAdmin(<AdminReviewsPage />);
        expect(await screen.findByText('Great work')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Average rating: 4 out of 5' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Actions for review by Bruce' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /delete review/i }));
        const dialog = await screen.findByRole('alertdialog');
        expect(within(dialog).getByText(/Telemetry/)).toBeInTheDocument();
        expect(api.deleteAdminReview).not.toHaveBeenCalled();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete review' }));
        await waitFor(() => expect(api.deleteAdminReview).toHaveBeenCalledWith('proj_1'));
        expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
    });

    it('cancel keeps the review', async () => {
        api.getAdminReviews.mockResolvedValue([review]);
        renderAdmin(<AdminReviewsPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for review by Bruce' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /delete review/i }));
        await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
        expect(api.deleteAdminReview).not.toHaveBeenCalled();
    });
});
