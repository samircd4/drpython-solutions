import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import ServiceEditor from './ServiceEditor';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', () => ({
    api: {
        getServiceCategories: vi.fn(),
        createAdminService: vi.fn(),
        updateAdminService: vi.fn(),
        reviewAdminService: vi.fn(),
        createSellerService: vi.fn(),
        updateSellerService: vi.fn(),
        uploadServiceImage: vi.fn(),
        uploadSellerServiceImage: vi.fn(),
    },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const service = {
    id: 'SVC-007',
    slug: 'scraper',
    title: 'Scraper',
    category: 'Web Scraping',
    delivery: 'Up to 5 days',
    description: 'Short',
    longDescription: '## Long',
    features: ['Proxies'],
    badges: ['Pro'],
    faqs: [],
    roadmap: [],
    tiers: {
        basic: { name: 'Basic', price: 100, delivery_time: '3 days', revisions: 1, features: [] },
        premium: { name: 'Premium', price: 500, delivery_time: '7 days', revisions: 3, features: [] },
    },
    cover_image_url: '',
    gallery: [],
    is_published: true,
    is_featured: false,
    approval_status: 'approved',
    image: '/images/service-code.png',
};

const stepButton = (name) => screen.getByRole('button', { name: new RegExp(`^Step \\d: ${name}`) });
const heading = () => screen.getByRole('heading', { level: 2 });

describe('Service editor wizard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getServiceCategories.mockResolvedValue([{ id: 1, name: 'Development' }, { id: 2, name: 'Web Scraping' }]);
    });

    it('walks a seller through the steps, one at a time, and submits for review', async () => {
        api.uploadSellerServiceImage.mockResolvedValue({ image_url: 'https://api.test/media/services/2026/12/a.png' });
        api.createSellerService.mockResolvedValue({ id: 'SVC-010', slug: 'new' });
        const user = userEvent.setup();
        renderAdmin(<ServiceEditor scope="seller" />);

        // Later steps are locked, and there is no submit button yet.
        expect(heading()).toHaveTextContent('1. Overview');
        expect(stepButton('Packages')).toBeDisabled();
        expect(screen.queryByRole('button', { name: /submit for review/i })).not.toBeInTheDocument();

        // Next validates the current step and stays put.
        await user.click(screen.getByRole('button', { name: /next: packages/i }));
        expect(await screen.findByText('Add a title.')).toBeInTheDocument();
        expect(heading()).toHaveTextContent('1. Overview');

        await user.type(screen.getByLabelText('Title'), 'Data pipeline');
        await user.click(screen.getByRole('combobox', { name: 'Category' }));
        await user.click(await screen.findByRole('option', { name: 'Development' }));
        await user.type(screen.getByLabelText('Usual delivery time'), 'Up to 5 days');
        await user.click(screen.getByRole('button', { name: /next: packages/i }));
        await waitFor(() => expect(heading()).toHaveTextContent('2. Packages'));
        expect(stepButton('Details')).toBeDisabled();

        // Packages: Basic only.
        await user.click(screen.getByRole('button', { name: /next: details/i }));
        expect(await screen.findAllByText('Enter a price.')).not.toHaveLength(0);
        expect(heading()).toHaveTextContent('2. Packages');
        await user.type(screen.getAllByLabelText('Price (USD)')[0], '1,299.50');
        await user.type(screen.getAllByLabelText('Delivery time')[0], '3 days');
        for (const name of ['Standard', 'Premium']) {
            await user.click(screen.getByRole('tab', { name: new RegExp(name) }));
            const panel = screen.getByRole('tabpanel', { name: new RegExp(name) });
            await user.click(within(panel).getByRole('switch', { name: 'Offer this package' }));
        }
        await user.click(screen.getByRole('button', { name: /next: details/i }));
        await waitFor(() => expect(heading()).toHaveTextContent('3. Details'));

        // Back keeps what was typed.
        await user.click(screen.getByRole('button', { name: 'Back' }));
        expect(screen.getAllByLabelText('Price (USD)')[0]).toHaveValue('1,299.50');
        await user.click(stepButton('Details'));
        await waitFor(() => expect(heading()).toHaveTextContent('3. Details'));
        await user.click(screen.getByRole('button', { name: /next: images/i }));

        // Images: upload only, no URL boxes.
        await waitFor(() => expect(heading()).toHaveTextContent('4. Images'));
        expect(screen.queryByPlaceholderText('https://…')).not.toBeInTheDocument();
        expect(screen.queryByPlaceholderText(/paste an image url/i)).not.toBeInTheDocument();
        await user.upload(screen.getByTestId('cover_image_url-file-input'), new File(['x'], 'a.png', { type: 'image/png' }));
        expect(await screen.findByAltText('Cover image preview')).toHaveAttribute('src', 'https://api.test/media/services/2026/12/a.png');
        await user.click(screen.getByRole('button', { name: /next: review/i }));

        // Review: summary, the review notice, and the submit button.
        await waitFor(() => expect(heading()).toHaveTextContent('5. Review'));
        // Reaching the last step must not submit (Next and Submit are separate buttons).
        expect(api.createSellerService).not.toHaveBeenCalled();
        expect(screen.getByText('Data pipeline')).toBeInTheDocument();
        expect(screen.getByText('$1,299.50')).toBeInTheDocument();
        expect(screen.getByText(/an admin reviews every new service/i)).toBeInTheDocument();
        expect(screen.queryByRole('switch', { name: 'Published' })).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Submit for review' }));

        await waitFor(() => expect(api.createSellerService).toHaveBeenCalledTimes(1));
        const payload = api.createSellerService.mock.calls[0][0];
        expect(payload).toMatchObject({ title: 'Data pipeline', category_name: 'Development', cover_image_url: 'https://api.test/media/services/2026/12/a.png' });
        expect(payload.tiers).toEqual({
            basic: { name: 'Basic', price: 1299.5, delivery_time: '3 days', revisions: 1, description: '', features: [] },
        });
        for (const key of ['is_published', 'is_featured', 'badges']) expect(payload).not.toHaveProperty(key);
        await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/services'));
        expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/sent for review/i));
    }, 15_000); // five steps of user-event typing; slow when the whole suite runs in parallel

    it('lets staff jump around an existing service and puts a server tier error on its step and tab', async () => {
        api.updateAdminService.mockRejectedValueOnce(
            Object.assign(new Error('Bad Request'), { status: 400, data: { tiers: { premium: { price: ['The price must be $1,000,000 or less.'] } } } }),
        );
        const user = userEvent.setup();
        renderAdmin(<ServiceEditor scope="admin" service={service} />);
        expect(screen.getByLabelText('Usual delivery time')).toHaveValue('Up to 5 days');

        await user.click(stepButton('Review'));
        await waitFor(() => expect(heading()).toHaveTextContent('5. Review'));
        expect(screen.getByRole('switch', { name: 'Published' })).toBeChecked();
        await user.click(screen.getByRole('button', { name: 'Save changes' }));

        expect(await screen.findByText('The price must be $1,000,000 or less.')).toBeInTheDocument();
        expect(heading()).toHaveTextContent('2. Packages');
        expect(screen.getByRole('tab', { name: /premium/i })).toHaveAttribute('data-state', 'active');
        const payload = api.updateAdminService.mock.calls[0][1];
        expect(payload).toMatchObject({ long_description: '## Long', category_name: 'Web Scraping', is_published: true, badges: ['Pro'] });
        expect(push).not.toHaveBeenCalled();
    });

    it("shows staff the review bar on a seller's pending listing", async () => {
        const pendingService = { ...service, is_published: false, approval_status: 'pending', seller_username: 'sam', seller: { name: 'Sam Seller' } };
        api.reviewAdminService.mockResolvedValueOnce({ ...pendingService, approval_status: 'rejected', review_note: 'Fix it' });
        api.reviewAdminService.mockResolvedValueOnce({ ...pendingService, approval_status: 'approved', is_published: true });
        const user = userEvent.setup();
        renderAdmin(<ServiceEditor scope="admin" service={pendingService} />);
        expect(screen.getByText('Waiting for your review')).toBeInTheDocument();
        expect(screen.getByText(/sam seller sent this listing/i)).toBeInTheDocument();

        // Request changes needs a note.
        await user.click(screen.getByRole('button', { name: 'Request changes' }));
        const dialog = await screen.findByRole('dialog');
        await user.click(within(dialog).getByRole('button', { name: 'Send to seller' }));
        expect(await within(dialog).findByText('Tell the seller what to change.')).toBeInTheDocument();
        await user.type(within(dialog).getByLabelText('Note to the seller'), 'Fix it');
        await user.click(within(dialog).getByRole('button', { name: 'Send to seller' }));
        await waitFor(() => expect(api.reviewAdminService).toHaveBeenCalledWith('SVC-007', { decision: 'reject', note: 'Fix it' }));

        // Approving is blocked while there are unsaved edits.
        await user.type(screen.getByLabelText('Title'), '!');
        expect(screen.getByRole('button', { name: /approve and publish/i })).toBeDisabled();
        expect(screen.getByText(/save your edits first/i)).toBeInTheDocument();
    });

    it("tells a seller what the admin asked to change", () => {
        renderAdmin(<ServiceEditor scope="seller" service={{ ...service, approval_status: 'rejected', review_note: 'Add a cover image.' }} />);
        expect(screen.getByText('Changes requested')).toBeInTheDocument();
        expect(screen.getByText('Add a cover image.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /next: packages/i })).toBeInTheDocument();
    });

    it('shows the server reason when an upload is refused', async () => {
        api.uploadServiceImage.mockRejectedValue(
            Object.assign(new Error('Bad Request'), { status: 400, data: { file: ['Images must be 5 MB or smaller.'] } }),
        );
        const user = userEvent.setup();
        renderAdmin(<ServiceEditor scope="admin" service={service} />);
        await user.click(stepButton('Images'));
        await waitFor(() => expect(heading()).toHaveTextContent('4. Images'));
        await user.upload(screen.getByTestId('cover_image_url-file-input'), new File(['x'], 'big.png', { type: 'image/png' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Images must be 5 MB or smaller.'));
        // Nothing was saved: the empty upload button (named by its "Cover image" label) is still there.
        expect(screen.getByRole('button', { name: 'Cover image' })).toHaveTextContent(/upload cover image/i);
    });
});
