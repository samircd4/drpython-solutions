import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';
import CodeBlock from './CodeBlock';

/**
 * Admin/seller-authored markdown on the light public pages (service descriptions,
 * case studies). Token colours only. A leading "# Title" is rendered as a section
 * heading because the page already has the real <h1>.
 */
const components = {
    h1: (p) => <h2 className="mt-12 mb-4 text-2xl font-semibold tracking-tight text-foreground first:mt-0 md:text-3xl" {...p} />,
    h2: (p) => <h2 className="mt-12 mb-4 text-2xl font-semibold tracking-tight text-foreground first:mt-0" {...p} />,
    h3: (p) => <h3 className="mt-8 mb-3 text-lg font-semibold text-foreground" {...p} />,
    h4: (p) => <h4 className="mt-6 mb-2 font-semibold text-foreground" {...p} />,
    p: (p) => <p className="mb-5 leading-relaxed text-muted-foreground md:text-lg" {...p} />,
    ul: (p) => <ul className="mb-6 list-disc space-y-2 pl-5 text-muted-foreground marker:text-brand-ink md:text-lg" {...p} />,
    ol: (p) => <ol className="mb-6 list-decimal space-y-2 pl-5 text-muted-foreground marker:font-mono marker:text-brand-ink md:text-lg" {...p} />,
    li: (p) => <li className="pl-1 leading-relaxed" {...p} />,
    a: (p) => <a className="font-medium text-brand-ink underline underline-offset-4" target="_blank" rel="noopener noreferrer" {...p} />,
    strong: (p) => <strong className="font-semibold text-foreground" {...p} />,
    hr: () => <hr className="my-10 border-border" />,
    blockquote: (p) => <blockquote className="mb-6 border-l-2 border-primary pl-4 text-foreground" {...p} />,
    table: (p) => (
        <div className="mb-6 overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm" {...p} />
        </div>
    ),
    th: (p) => <th className="border-b border-border bg-muted px-4 py-2 font-semibold text-foreground" {...p} />,
    td: (p) => <td className="border-b border-border px-4 py-2 text-muted-foreground" {...p} />,
    // Fenced blocks: CodeBlock owns the box (language label + copy); <code> inside stays unstyled.
    pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
    code: ({ className, ...p }) => (
        <code className={cn('rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em] text-foreground', className)} {...p} />
    ),
    img: ({ alt = '', ...p }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt={alt} loading="lazy" className="my-6 w-full rounded-xl border border-border" {...p} />
    ),
};

const normalise = (t) => t.replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();

/** Drops a leading "# Heading" when it repeats the page title (authors often paste it in). */
export function withoutLeadingTitle(markdown, title) {
    if (!markdown || !title) return markdown;
    const m = /^\s*#\s+(.+?)[ \t]*(?:\r?\n|$)/.exec(markdown);
    return m && normalise(m[1]) === normalise(title) ? markdown.slice(m[0].length).replace(/^\s+/, '') : markdown;
}

export default function Markdown({ children, className, pageTitle }) {
    const source = withoutLeadingTitle(children, pageTitle);
    if (!source) return null;
    return (
        <div className={cn('max-w-prose', className)}>
            <ReactMarkdown components={components}>{source}</ReactMarkdown>
        </div>
    );
}
