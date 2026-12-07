import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import SellerProfileTab from './SellerProfileTab';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({
    api: { getSellerProfile: vi.fn(), updateSellerProfile: vi.fn(), getSellerLeads: vi.fn() },
}));

const PROFILE = {
    id: 'SLR-001',
    slug: 'ada-lovelace',
    display_name: 'Ada Lovelace',
    name: 'Ada Lovelace',
    title_headline: 'Scrapers and ETL',
    bio: 'I build pipelines.',
    skills: ['Python'],
    languages: [{ name: 'English', level: 'native' }],
    is_public: false,
    hidden_by_staff: false,
    status: 'active',
    seller_level: 'Level 1 Seller',
    rating: 0,
    reviews_count: 0,
    avatar_url: null,
    is_visible: false,
    hidden_reason: 'not_public',
};

describe('SellerProfileTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getSellerProfile.mockResolvedValue(PROFILE);
        api.getSellerLeads.mockResolvedValue([]);
    });

    it('shows the saved profile, why it is private, and no enquiries', async () => {
        renderAdmin(<SellerProfileTab />);
        expect(await screen.findByDisplayValue('Scrapers and ETL')).toBeInTheDocument();
        expect(screen.getByText('Your profile is private')).toBeInTheDocument();
        expect(screen.getByText('New seller, no reviews yet')).toBeInTheDocument();
        expect(screen.getByText(/\/sellers\/ada-lovelace/)).toBeInTheDocument();
        expect(await screen.findByText('No enquiries yet')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /view public page/i })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
    });

    it('saves only what changed and shows the live state', async () => {
        api.updateSellerProfile.mockResolvedValue({ ...PROFILE, is_public: true, is_visible: true, hidden_reason: null, skills: ['Python', 'Scrapy'] });
        renderAdmin(<SellerProfileTab />);
        await userEvent.click(await screen.findByRole('switch', { name: /show my profile publicly/i }));
        await userEvent.type(screen.getByRole('textbox', { name: 'Skills' }), 'Scrapy{Enter}');
        expect(screen.getByRole('button', { name: 'Remove Scrapy' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

        await waitFor(() => expect(api.updateSellerProfile).toHaveBeenCalledWith({ skills: ['Python', 'Scrapy'], is_public: true }));
        expect(await screen.findByText('Your profile is live')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /view public page/i })).toHaveAttribute('href', '/sellers/ada-lovelace');
        expect(toast.success).toHaveBeenCalled();
    });

    it('cleans the address as it is typed and shows a server slug error on the field', async () => {
        api.updateSellerProfile.mockRejectedValue(
            Object.assign(new Error('Bad request'), { status: 400, data: { slug: ['That address is already taken.'] } }),
        );
        renderAdmin(<SellerProfileTab />);
        const slug = await screen.findByRole('textbox', { name: 'Profile address' });
        await userEvent.clear(slug);
        await userEvent.type(slug, 'Ada Codes');
        expect(slug).toHaveValue('ada-codes');
        await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

        expect(await screen.findByText('That address is already taken.')).toBeInTheDocument();
        expect(api.updateSellerProfile).toHaveBeenCalledWith({ slug: 'ada-codes' });
    });

    it('blocks a reserved address before sending', async () => {
        renderAdmin(<SellerProfileTab />);
        const slug = await screen.findByRole('textbox', { name: 'Profile address' });
        await userEvent.clear(slug);
        await userEvent.type(slug, 'admin');
        await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
        expect(await screen.findByText(/reserved/)).toBeInTheDocument();
        expect(api.updateSellerProfile).not.toHaveBeenCalled();
    });

    it('adds and removes language rows', async () => {
        renderAdmin(<SellerProfileTab />);
        await userEvent.click(await screen.findByRole('button', { name: 'Add language' }));
        expect(screen.getByRole('textbox', { name: 'Language 2' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Remove language 1' }));
        expect(screen.queryByRole('textbox', { name: 'Language 2' })).not.toBeInTheDocument();
    });

    it('explains a staff hide', async () => {
        api.getSellerProfile.mockResolvedValue({ ...PROFILE, is_public: true, hidden_by_staff: true, hidden_reason: 'hidden_by_staff' });
        renderAdmin(<SellerProfileTab />);
        expect(await screen.findByText('Hidden by staff')).toBeInTheDocument();
    });

    it('lists enquiries with a reply link', async () => {
        api.getSellerLeads.mockResolvedValue([
            { id: 1, title: 'Need a scraper', description: 'Daily prices', client_name: 'Bruce', client_email: 'b@w.test', estimated_budget: '$500', status: 'New', created_at: '2026-12-01T10:00:00Z' },
        ]);
        renderAdmin(<SellerProfileTab />);
        const item = (await screen.findByText('Need a scraper')).closest('li');
        expect(within(item).getByRole('link', { name: /b@w.test/ })).toHaveAttribute('href', 'mailto:b@w.test');
        expect(within(item).getByText('Budget: $500')).toBeInTheDocument();
    });
});
