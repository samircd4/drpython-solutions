import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';

// Radix menus/selects call these; jsdom doesn't implement them.
if (typeof Element !== 'undefined') {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
}

/** Render an admin page with a fresh QueryClient (no retries) and the tooltip provider the shell gives. */
export function renderAdmin(ui) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return {
        client,
        ...render(
            <QueryClientProvider client={client}>
                <TooltipProvider>{ui}</TooltipProvider>
            </QueryClientProvider>,
        ),
    };
}
