'use client';

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { TrendingUp } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { EmptyState } from '@/components/admin/PageState';

const config = { revenue: { label: 'Revenue', color: 'var(--chart-1)' } };
const usd = (n) => `$${Number(n || 0).toLocaleString()}`;

/** Paid invoice revenue per month (`stats.revenue_overview`, dollars). */
export default function RevenueChart({ data = [] }) {
    const hasRevenue = data.some((d) => Number(d.revenue) > 0);
    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="size-4 text-primary" aria-hidden />
                    Revenue
                </CardTitle>
                <CardDescription>Paid invoices, last 6 months</CardDescription>
            </CardHeader>
            <CardContent>
                {hasRevenue ? (
                    <ChartContainer config={config} className="aspect-auto h-64 w-full">
                        <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
                            <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={usd} />
                            <ChartTooltip
                                content={<ChartTooltipContent formatter={(value) => usd(value)} indicator="line" />}
                            />
                            <Line
                                dataKey="revenue"
                                type="monotone"
                                stroke="var(--color-revenue)"
                                strokeWidth={2}
                                dot={{ r: 3, fill: 'var(--color-revenue)' }}
                                activeDot={{ r: 5 }}
                                isAnimationActive={false}
                            />
                        </LineChart>
                    </ChartContainer>
                ) : (
                    <EmptyState
                        icon={TrendingUp}
                        title="No paid invoices yet"
                        description="Revenue shows here once invoices are marked paid."
                        className="h-64"
                    />
                )}
            </CardContent>
        </Card>
    );
}
