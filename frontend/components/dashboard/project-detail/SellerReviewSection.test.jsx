import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import SellerReviewSection from './SellerReviewSection';

vi.mock('@/lib/api', () => ({ api: { getSellerProjectReview: vi.fn(), submitSellerProjectReview: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('SellerReviewSection', () => {
    beforeEach(() => vi.clearAllMocks());

    it('renders nothing before the project is completed', () => {
        const { container } = renderAdmin(<SellerReviewSection projectId="PRJ-1" projectStatus="active" />);
        expect(container).toBeEmptyDOMElement();
        expect(api.getSellerProjectReview).not.toHaveBeenCalled();
    });

    it('is locked until the client has reviewed', async () => {
        api.getSellerProjectReview.mockResolvedValue({ client_reviewed: false, review: null });
        renderAdmin(<SellerReviewSection projectId="PRJ-1" projectStatus="completed" />);
        expect(await screen.findByText('You can review the client once they have reviewed this project.')).toBeInTheDocument();
    });

    it('needs every rating, then sends the review', async () => {
        api.getSellerProjectReview.mockResolvedValue({ client_reviewed: true, review: null });
        api.submitSellerProjectReview.mockResolvedValue({});
        renderAdmin(<SellerReviewSection projectId="PRJ-1" projectStatus="completed" />);
        const send = await screen.findByRole('button', { name: 'Send review' });
        await userEvent.click(send);
        expect(await screen.findAllByText('Pick a rating.')).toHaveLength(3);
        expect(api.submitSellerProjectReview).not.toHaveBeenCalled();

        for (const group of ['Communication', 'Clear brief', 'Payment']) {
            const radios = screen.getByRole('radiogroup', { name: group });
            await userEvent.click(radios.querySelectorAll('[role="radio"]')[3]);
        }
        await userEvent.type(screen.getByRole('textbox'), 'Clear brief, paid fast');
        await userEvent.click(send);
        await waitFor(() =>
            expect(api.submitSellerProjectReview).toHaveBeenCalledWith('PRJ-1', {
                rating_communication: 4,
                rating_requirements: 4,
                rating_payment: 4,
                comment: 'Clear brief, paid fast',
            }),
        );
    });
});
