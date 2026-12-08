'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { UserSocketProvider } from '@/components/chat/UserSocketProvider';

export default function Providers({ children }) {
    // One client per browser session; created lazily so it is not shared across SSR requests.
    const [queryClient] = useState(
        () =>
            new QueryClient({
                defaultOptions: {
                    queries: {
                        staleTime: 30_000,
                        retry: 1,
                        refetchOnWindowFocus: false,
                    },
                },
            }),
    );

    return (
        <QueryClientProvider client={queryClient}>
            {/* One ws/me/ socket per tab for a signed-in client or seller (badge, widget, Messages). */}
            <UserSocketProvider>{children}</UserSocketProvider>
            {process.env.NODE_ENV === 'development' ? <ReactQueryDevtools initialIsOpen={false} /> : null}
        </QueryClientProvider>
    );
}
