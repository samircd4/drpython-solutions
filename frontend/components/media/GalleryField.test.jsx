import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import GalleryField from './GalleryField';
import { useUploadCmsImage } from '@/hooks/useAdminCms';

vi.mock('@/lib/api', () => ({ api: { uploadCMSImage: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const A = 'https://cdn.test/a.png';
const B = 'https://cdn.test/b.png';
const C = 'https://cdn.test/c.png';

/** Controlled wrapper that exposes the latest values to the test. */
function Harness({ initial = [], cover: initialCover = '', onInsert, spy }) {
    const [gallery, setGallery] = useState(initial);
    const [cover, setCover] = useState(initialCover);
    spy({ gallery, cover });
    return (
        <GalleryField
            useUpload={useUploadCmsImage}
            value={gallery}
            onChange={setGallery}
            cover={cover}
            onCoverChange={setCover}
            onInsert={onInsert}
        />
    );
}

const png = (name) => new File(['x'], name, { type: 'image/png' });

async function openMenu(user, n) {
    await user.click(screen.getByRole('button', { name: `Actions for Gallery image ${n}` }));
}

describe('GalleryField', () => {
    let latest;
    const spy = (v) => {
        latest = v;
    };

    beforeEach(() => {
        vi.clearAllMocks();
        latest = null;
    });

    it('uploads several files one after another and keeps the ones that succeed', async () => {
        api.uploadCMSImage
            .mockResolvedValueOnce({ image_url: A })
            .mockRejectedValueOnce(new Error('This file isn’t a valid image.'))
            .mockResolvedValueOnce({ image_url: C });
        const user = userEvent.setup();
        renderAdmin(<Harness spy={spy} />);
        await user.upload(screen.getByTestId('gallery-file-input'), [png('1.png'), png('2.png'), png('3.png')]);
        await waitFor(() => expect(latest.gallery).toEqual([A, C]));
        expect(api.uploadCMSImage).toHaveBeenCalledTimes(3);
        expect(toast.error).toHaveBeenCalledWith('This file isn’t a valid image.');
        expect(screen.getByText('2 / 12')).toBeInTheDocument();
    });

    it('reorders, sets a cover (swapping the old one in) and removes', async () => {
        const user = userEvent.setup();
        renderAdmin(<Harness initial={[A, B]} cover={C} spy={spy} />);

        await openMenu(user, 2);
        await user.click(await screen.findByRole('menuitem', { name: 'Move earlier' }));
        expect(latest.gallery).toEqual([B, A]);

        await openMenu(user, 1);
        await user.click(await screen.findByRole('menuitem', { name: 'Set as cover' }));
        expect(latest).toEqual({ gallery: [C, A], cover: B });

        await openMenu(user, 2);
        await user.click(await screen.findByRole('menuitem', { name: 'Remove' }));
        expect(latest.gallery).toEqual([C]);
    });

    it('inserts an image into the content', async () => {
        const onInsert = vi.fn();
        const user = userEvent.setup();
        renderAdmin(<Harness initial={[A]} onInsert={onInsert} spy={spy} />);
        await openMenu(user, 1);
        await user.click(await screen.findByRole('menuitem', { name: 'Insert into content' }));
        expect(onInsert).toHaveBeenCalledWith(A);
    });

    it('adds by URL, rejecting non-URLs and duplicates', async () => {
        const user = userEvent.setup();
        renderAdmin(<Harness initial={[A]} spy={spy} />);
        const input = screen.getByRole('textbox', { name: /image url to add/i });
        await user.type(input, 'not a url{Enter}');
        expect(screen.getByText(/full image url/i)).toBeInTheDocument();
        await user.clear(input);
        await user.type(input, `${A}{Enter}`);
        expect(screen.getByText(/already in the gallery/i)).toBeInTheDocument();
        await user.clear(input);
        await user.type(input, B);
        await user.click(screen.getByRole('button', { name: 'Add' }));
        expect(latest.gallery).toEqual([A, B]);
    });

    it('stops at 12 images and skips extra uploads', async () => {
        const eleven = Array.from({ length: 11 }, (_, i) => `https://cdn.test/${i}.png`);
        api.uploadCMSImage.mockResolvedValue({ image_url: 'https://cdn.test/new.png' });
        const user = userEvent.setup();
        renderAdmin(<Harness initial={eleven} spy={spy} />);
        await user.upload(screen.getByTestId('gallery-file-input'), [png('a.png'), png('b.png')]);
        await waitFor(() => expect(latest.gallery).toHaveLength(12));
        expect(api.uploadCMSImage).toHaveBeenCalledTimes(1);
        expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/1 skipped/));
        expect(screen.getByRole('button', { name: /upload images/i })).toBeDisabled();
        expect(within(screen.getByRole('list', { name: 'Gallery images' })).getAllByRole('listitem')).toHaveLength(12);
    });
});
