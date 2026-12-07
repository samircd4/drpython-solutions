import { Badge } from '@/components/ui/badge';

/** Technology tags on the project. */
export default function ProjectTechStackSection({ tags }) {
    if (!tags?.length) return null;
    return (
        <section aria-labelledby="stack-heading" className="space-y-2">
            <h2 id="stack-heading" className="text-sm font-medium text-foreground">Tech stack</h2>
            <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                    <Badge key={t} variant="outline" className="font-normal text-muted-foreground">
                        {t}
                    </Badge>
                ))}
            </div>
        </section>
    );
}
