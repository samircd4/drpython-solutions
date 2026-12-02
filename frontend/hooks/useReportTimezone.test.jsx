import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import { browserTimezone, useReportTimezone } from './useReportTimezone';

vi.mock('@/lib/api', () => ({ api: { updateMyTimezone: vi.fn() } }));

function Probe({ user }) {
    useReportTimezone(user);
    return null;
}

describe('useReportTimezone', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.sessionStorage.clear();
        api.updateMyTimezone.mockResolvedValue({});
    });

    it('sends the browser timezone once per session', async () => {
        const user = { id: 7 };
        const client = new QueryClient();
        const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        const { rerender } = render(<Probe user={user} />, { wrapper });
        await waitFor(() => expect(api.updateMyTimezone).toHaveBeenCalledWith(browserTimezone()));
        rerender(<Probe user={{ ...user }} />);
        expect(api.updateMyTimezone).toHaveBeenCalledTimes(1);
    });

    it('skips users whose profile already has it, and signed-out visitors', () => {
        renderAdmin(<Probe user={{ id: 7, client_profile: { timezone: browserTimezone() } }} />);
        renderAdmin(<Probe user={null} />);
        expect(api.updateMyTimezone).not.toHaveBeenCalled();
    });
});
