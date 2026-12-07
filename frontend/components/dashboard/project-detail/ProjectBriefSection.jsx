/** The project description as the client wrote it. */
export default function ProjectBriefSection({ description }) {
    return (
        <section aria-labelledby="brief-heading" className="space-y-2">
            <h2 id="brief-heading" className="text-sm font-medium text-foreground">Brief</h2>
            {description ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{description}</p>
            ) : (
                <p className="text-sm text-muted-foreground">No brief yet.</p>
            )}
        </section>
    );
}
