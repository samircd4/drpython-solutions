import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** One headline number on a dashboard tab (client projects, seller earnings). */
export default function StatCard({ icon: Icon, label, value, hint, loading = false }) {
    return (
        <Card className="gap-0 py-4">
            <CardContent className="flex items-start justify-between gap-3 px-4">
                <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    {loading ? (
                        <Skeleton className="mt-2 h-7 w-24" />
                    ) : (
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
                    )}
                    <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                </span>
            </CardContent>
        </Card>
    );
}
