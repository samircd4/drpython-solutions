import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SidebarProvider } from '@/components/ui/sidebar';
import AppSidebar from './AppSidebar';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/leads' }));

beforeAll(() => {
    // jsdom has no matchMedia; render the desktop sidebar.
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
});

function renderSidebar(props) {
    return render(
        <SidebarProvider>
            <AppSidebar unread={{ leads: 0, reviews: 0, messages: 0 }} onLogout={() => {}} {...props} />
        </SidebarProvider>,
    );
}

describe('AppSidebar', () => {
    it('links every admin page and marks the current one active', () => {
        renderSidebar();
        for (const label of ['Dashboard', 'Services', 'Leads', 'Projects', 'Clients', 'Billing', 'Content (CMS)', 'Reviews', 'Messages', 'Settings']) {
            expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
        }
        expect(screen.getByRole('link', { name: 'Leads' })).toHaveAttribute('data-active', 'true');
        expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('data-active', 'false');
    });

    it('shows unread counts only where there are any', () => {
        renderSidebar({ unread: { leads: 0, reviews: 4, messages: 120 } });
        expect(screen.getByLabelText('4 new')).toHaveTextContent('4');
        expect(screen.getByLabelText('120 new')).toHaveTextContent('99+');
        expect(screen.queryByLabelText('0 new')).not.toBeInTheDocument();
    });

    it('logs out', async () => {
        const onLogout = vi.fn();
        renderSidebar({ onLogout });
        await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
        expect(onLogout).toHaveBeenCalled();
    });
});
