import { describe, expect, it, vi, beforeAll } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ProjectCompleteDialog from './ProjectCompleteDialog';

beforeAll(() => {
    globalThis.URL.createObjectURL ??= () => 'blob:preview';
    globalThis.URL.revokeObjectURL ??= () => {};
});

const png = (bytes = 10) => new File([new Uint8Array(bytes)], 'done.png', { type: 'image/png' });

function setup() {
    const onConfirm = vi.fn();
    render(<ProjectCompleteDialog open onOpenChange={() => {}} pending={false} onConfirm={onConfirm} />);
    const input = document.getElementById('completion-image');
    return { onConfirm, input };
}

describe('ProjectCompleteDialog', () => {
    it('completes without an image', () => {
        const { onConfirm } = setup();
        fireEvent.click(screen.getByRole('button', { name: /mark complete/i }));
        expect(onConfirm).toHaveBeenCalledWith(null);
    });

    it('passes the chosen image File, shown as a preview', () => {
        const { onConfirm, input } = setup();
        const file = png();
        fireEvent.change(input, { target: { files: [file] } });
        expect(screen.getByAltText('Completion preview')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /mark complete/i }));
        expect(onConfirm).toHaveBeenCalledWith(file);
    });

    it('refuses files over 5 MB and non-images before anything is sent', () => {
        const { input } = setup();
        fireEvent.change(input, { target: { files: [png(5 * 1024 * 1024 + 1)] } });
        expect(screen.getByRole('alert')).toHaveTextContent('5 MB or smaller');
        fireEvent.change(input, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } });
        expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG, WebP or GIF');
        expect(screen.queryByAltText('Completion preview')).toBeNull();
    });
});
