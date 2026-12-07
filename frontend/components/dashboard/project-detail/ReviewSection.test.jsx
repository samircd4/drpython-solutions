import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import ReviewSection from './ReviewSection';

vi.mock('@/lib/api', () => ({
    api: { getProjectReview: vi.fn(), submitProjectReview: vi.fn() },
    getFullAvatarUrl: (u) => u,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const notFound = () => Object.assign(new Error('Not reviewed yet.'), { status: 404 });
const props = { projectId: 'PRJ-1', projectTitle: 'Scraper', completionImageUrl: '' };

describe('ReviewSection', () => {
    beforeEach(() => vi.clearAllMocks());

    it('renders nothing on an open project the client has not reviewed', async () => {
        api.getProjectReview.mockRejectedValue(notFound());
        const { container } = renderAdmin(<ReviewSection {...props} projectStatus="active" />);
        await waitFor(() => expect(api.getProjectReview).toHaveBeenCalledWith('PRJ-1'));
        expect(container).toBeEmptyDOMElement();
    });

    it('shows a submitted review', async () => {
        api.getProjectReview.mockResolvedValue({
            id: 1, rating_communication: 5, rating_quality: 4, rating_timeliness: 5, average_rating: 4.7, comment: 'Great work',
        });
        renderAdmin(<ReviewSection {...props} projectStatus="completed" />);
        expect(await screen.findByText('Thanks for your review')).toBeInTheDocument();
        expect(screen.getByText('“Great work”')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Send review' })).not.toBeInTheDocument();
    });

    it('needs every rating, then sends the review with the portfolio consent', async () => {
        api.getProjectReview.mockRejectedValue(notFound());
        api.submitProjectReview.mockResolvedValue({ id: 2, rating_communication: 5, rating_quality: 5, rating_timeliness: 5 });
        renderAdmin(<ReviewSection {...props} completionImageUrl="/media/p.png" projectStatus="completed" />);

        const send = await screen.findByRole('button', { name: 'Send review' });
        await userEvent.click(send);
        expect(await screen.findAllByText('Pick a rating.')).toHaveLength(3);
        expect(api.submitProjectReview).not.toHaveBeenCalled();

        for (const group of ['Communication', 'Quality', 'Timeliness']) {
            const radios = screen.getByRole('radiogroup', { name: group });
            await userEvent.click(radios.querySelectorAll('[role="radio"]')[4]);
        }
        await userEvent.click(screen.getByRole('checkbox', { name: 'Show this image in the public portfolio' }));
        await userEvent.type(screen.getByRole('textbox'), 'Fast and clean');
        await userEvent.click(send);
        await waitFor(() =>
            expect(api.submitProjectReview).toHaveBeenCalledWith('PRJ-1', {
                rating_communication: 5,
                rating_quality: 5,
                rating_timeliness: 5,
                comment: 'Fast and clean',
                accept_portfolio_image: false,
            }),
        );
    });
});
