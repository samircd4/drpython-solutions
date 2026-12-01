import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPrice } from '@/lib/service-utils';

/** Side-by-side packages, built only from the service's own tier data. */
export default function ServiceCompare({ tiers, activeKey }) {
    const features = [...new Set(tiers.flatMap((t) => t.features))];
    const rows = [
        { label: 'Price', render: (t) => <span className="font-mono font-semibold">{formatPrice(t.price)}</span> },
        { label: 'Delivery', render: (t) => <span className="font-mono">{t.delivery || '—'}</span> },
        { label: 'Revisions', render: (t) => <span className="font-mono">{t.revisions ?? '—'}</span> },
        ...features.map((f) => ({
            label: f,
            render: (t) =>
                t.features.includes(f) ? (
                    <Check className="mx-auto size-4 text-brand-ink" aria-label="Included" />
                ) : (
                    <Minus className="mx-auto size-4 text-muted-foreground" aria-label="Not included" />
                ),
        })),
    ];

    return (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[32rem] border-separate border-spacing-0 overflow-hidden rounded-2xl border border-border bg-card text-sm">
                <caption className="sr-only">Package comparison</caption>
                <thead>
                    <tr>
                        <th scope="col" className="border-b border-border p-4 text-left font-medium text-muted-foreground">
                            What you get
                        </th>
                        {tiers.map((t) => (
                            <th
                                key={t.key}
                                scope="col"
                                className={cn(
                                    'border-b border-border p-4 text-center font-semibold capitalize',
                                    t.key === activeKey && 'bg-accent text-brand-ink',
                                )}
                            >
                                {t.key}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={row.label}>
                            <th
                                scope="row"
                                className={cn(
                                    'p-4 text-left font-normal text-foreground',
                                    i < rows.length - 1 && 'border-b border-border',
                                )}
                            >
                                {row.label}
                            </th>
                            {tiers.map((t) => (
                                <td
                                    key={t.key}
                                    className={cn(
                                        'p-4 text-center',
                                        i < rows.length - 1 && 'border-b border-border',
                                        t.key === activeKey && 'bg-accent/50',
                                    )}
                                >
                                    {row.render(t)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
