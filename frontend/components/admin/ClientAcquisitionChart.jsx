'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { EmptyState } from '@/components/admin/PageState';

const config = { clients: { label: 'New clients', color: 'var(--chart-2)' } };

/** Month-over-month change of the last two months, or null when it can't be computed. */
export function monthOverMonth(rows) {
    if (rows.length < 2) return null;
    const [prev, last] = rows.slice(-2).map((r) => r.clients);
    if (!prev) return null;
    return Math.round(((last - prev) / prev) * 100);
}

/** New client profiles per month (`stats.client_acquisition`: [{ name, clients }]). */
export default function ClientAcquisitionChart({ data = [] }) {
    const total = data.reduce((s, d) => s + d.clients, 0);
    const peak = Math.max(0, ...data.map((d) => d.clients));
    const avg = data.length ? Math.round(total / data.length) : 0;
    const mom = monthOverMonth(data);

    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Users className="size-4 text-primary" aria-hidden />
                    Client acquisition
                </CardTitle>
                <CardDescription>New clients, last 6 months</CardDescription>
                {mom != null && (
                    <CardAction>
                        <Badge variant="secondary" className="tabular-nums">
                            {mom > 0 ? '+' : ''}
                            {mom}% vs last month
                        </Badge>
                    </CardAction>
                )}
            </CardHeader>
            <CardContent className="space-y-4">
                <dl className="grid grid-cols-3 gap-2">
                    {[
                        ['Total', total],
                        ['Best month', peak],
                        ['Avg / month', avg],
                    ].map(([label, value]) => (
                        <div key={label} className="rounded-md border border-border px-3 py-2">
                            <dt className="text-xs text-muted-foreground">{label}</dt>
                            <dd className="text-lg font-semibold tabular-nums text-foreground">{value}</dd>
                        </div>
                    ))}
                </dl>
                {total === 0 ? (
                    <EmptyState icon={Users} title="No new clients in this period" className="h-44" />
                ) : (
                    <ChartContainer config={config} className="aspect-auto h-44 w-full">
                        <BarChart data={data} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
                            <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                            <Bar dataKey="clients" fill="var(--color-clients)" radius={4} isAnimationActive={false} />
                        </BarChart>
                    </ChartContainer>
                )}
            </CardContent>
        </Card>
    );
}
