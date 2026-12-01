import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import Markdown from './Markdown';

describe('Markdown', () => {
    it('demotes a leading # heading so the page keeps a single h1', () => {
        render(<Markdown>{'# Title in the body\n\nSome text.'}</Markdown>);
        expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'Title in the body' })).toBeInTheDocument();
    });

    it('opens links in a new tab safely', () => {
        render(<Markdown>{'[docs](https://example.com)'}</Markdown>);
        const link = screen.getByRole('link', { name: 'docs' });
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('renders fenced code inside a <pre>', () => {
        const { container } = render(<Markdown>{'```python\nprint("hi")\n```'}</Markdown>);
        expect(container.querySelector('pre code')).toHaveTextContent('print("hi")');
    });

    it('renders nothing for empty content', () => {
        const { container } = render(<Markdown>{''}</Markdown>);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('withoutLeadingTitle', () => {
    it('drops a leading heading that repeats the page title', async () => {
        const { withoutLeadingTitle } = await import('./Markdown');
        expect(withoutLeadingTitle('# High-Velocity Scraping!\n\nBody.', 'High velocity scraping')).toBe('Body.');
        expect(withoutLeadingTitle('# Another heading\n\nBody.', 'Title')).toBe('# Another heading\n\nBody.');
        expect(withoutLeadingTitle('Body only.', 'Title')).toBe('Body only.');
    });
});
