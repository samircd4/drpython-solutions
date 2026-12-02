'use client';

import { Cell, Label, Pie, PieChart } from 'recharts';
import { Briefcase } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { EmptyState } from '@/components/admin/PageState';

// Status names come from /admin/stats/ (project_status). Colours follow 06-design §1.
const STATUS = {
    Completed: { key: 'completed', color: 'var(--chart-5)' },
    'In Progress': { key: 'inProgress', color: 'var(--chart-3)' },
    Pending: { key: 'pending', color: 'var(--chart-4)' },
    Cancelled: { key: 'cancelled', color: 'var(--destructive)' },
};
const FALLBACK = { color: 'var(--muted-foreground)' };

/** Projects by status (`stats.project_status`: [{ name, count }]). */
export default function ProjectStatusChart({ data = [] }) {
    const rows = data.map((d) => {
        const s = STATUS[d.name] ?? { key: d.name, ...FALLBACK };
        return { name: d.name, key: s.key, count: d.count ?? d.value ?? 0, fill: s.color };
    });
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    const config = Object.fromEntries(rows.map((r) => [r.key, { label: r.name, color: r.fill }]));

    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Briefcase className="size-4 text-primary" aria-hidden />
                    Project status
                </CardTitle>
                <CardDescription>All projects by status</CardDescription>
            </CardHeader>
            <CardContent>
                {total === 0 ? (
                    <EmptyState icon={Briefcase} title="No projects yet" className="h-56" />
                ) : (
                    <div className="grid items-center gap-4 sm:grid-cols-[1fr_auto]">
                        <ChartContainer config={config} className="mx-auto aspect-square h-56">
                            <PieChart>
                                <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
                                <Pie
                                    data={rows.filter((r) => r.count > 0)}
                                    dataKey="count"
                                    nameKey="key"
                                    innerRadius="62%"
                                    strokeWidth={2}
                                    stroke="var(--card)"
                                    isAnimationActive={false}
                                >
                                    {rows
                                        .filter((r) => r.count > 0)
                                        .map((r) => (
                                            <Cell key={r.key} fill={r.fill} />
                                        ))}
                                    <Label
                                        content={({ viewBox }) =>
                                            viewBox?.cx != null ? (
                                                <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                                                    <tspan x={viewBox.cx} y={viewBox.cy} className="fill-foreground text-2xl font-semibold">
                                                        {total}
                                                    </tspan>
                                                    <tspan x={viewBox.cx} y={viewBox.cy + 20} className="fill-muted-foreground text-xs">
                                                        projects
                                                    </tspan>
                                                </text>
                                            ) : null
                                        }
                                    />
                                </Pie>
                            </PieChart>
                        </ChartContainer>
                        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-1">
                            {rows.map((r) => (
                                <li key={r.key} className="flex items-center gap-2">
                                    <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: r.fill }} />
                                    <span className="text-muted-foreground">{r.name}</span>
                                    <span className="ml-auto font-medium tabular-nums text-foreground">
                                        {r.count}
                                        <span className="ml-1 text-xs text-muted-foreground">
                                            ({Math.round((r.count / total) * 100)}%)
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
