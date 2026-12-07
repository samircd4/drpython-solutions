'use client';

import { Briefcase, CheckCircle2, CircleDollarSign, Clock } from 'lucide-react';
import StatCard from '@/components/dashboard/StatCard';
import { useSellerStats } from '@/hooks/useSellerDashboard';

const dollars = (n) =>
    `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Seller header numbers from GET /seller/stats/. Amounts arrive in dollars, from invoice cents. */
export default function SellerEarningsCard() {
    const { data, isPending, isError } = useSellerStats();
    // A failed stats call shows dashes; the projects table below has its own error state.
    const show = (value) => (isError ? '—' : value);

    return (
        <section aria-label="Earnings and orders" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard icon={CircleDollarSign} label="Total earnings" value={show(dollars(data?.total_earnings))} hint="From paid invoices" loading={isPending} />
            <StatCard icon={Clock} label="Pending payouts" value={show(dollars(data?.pending_payouts))} hint="Invoices sent, not yet paid" loading={isPending} />
            <StatCard icon={Briefcase} label="Active orders" value={show(data?.active_projects_count ?? 0)} hint="Not yet complete" loading={isPending} />
            <StatCard icon={CheckCircle2} label="Completed orders" value={show(data?.completed_projects_count ?? 0)} hint="Delivered and accepted" loading={isPending} />
        </section>
    );
}
