import ReactMarkdown from 'react-markdown';

// Dense dashboard sizes. react-markdown escapes raw HTML, so the body can't inject markup.
const components = {
    h1: (p) => <h3 className="mt-4 mb-2 text-base font-semibold text-foreground first:mt-0" {...p} />,
    h2: (p) => <h3 className="mt-4 mb-2 text-base font-semibold text-foreground first:mt-0" {...p} />,
    h3: (p) => <h4 className="mt-3 mb-1.5 text-sm font-semibold text-foreground" {...p} />,
    p: (p) => <p className="mb-3 text-sm leading-relaxed text-muted-foreground" {...p} />,
    ul: (p) => <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground" {...p} />,
    ol: (p) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground" {...p} />,
    a: (p) => <a className="text-primary underline underline-offset-4" target="_blank" rel="noopener noreferrer" {...p} />,
    strong: (p) => <strong className="font-semibold text-foreground" {...p} />,
    code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground" {...p} />,
    hr: () => <hr className="my-4 border-border" />,
};

/** A proposal body (Markdown) in dashboard type sizes. Shared by the admin and dashboard dialogs. */
export default function ProposalMarkdown({ children }) {
    if (!children) return <p className="text-sm text-muted-foreground italic">This proposal has no body yet.</p>;
    return <ReactMarkdown components={components}>{children}</ReactMarkdown>;
}
