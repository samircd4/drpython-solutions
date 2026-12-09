import { describe, expect, it } from 'vitest';
import {
    ATTACHMENT_ACCEPT,
    MAX_ATTACHMENT_BYTES,
    MAX_VIDEO_BYTES,
    fileExtension,
    formatBytes,
    isImageName,
    isVideoName,
    nameFromUrl,
    validateAttachment,
} from './chat-attachments';

const fakeFile = (name, size) => ({ name, size });

describe('chat-attachments', () => {
    it('accepts allowed types under the limit', () => {
        expect(validateAttachment(fakeFile('brief.PDF', 1000))).toBeNull();
        expect(validateAttachment(fakeFile('shot.png', MAX_ATTACHMENT_BYTES))).toBeNull();
    });

    it('rejects other types, oversize and empty files', () => {
        expect(validateAttachment(fakeFile('run.exe', 10))).toMatch(/isn't allowed/);
        expect(validateAttachment(fakeFile('page.html', 10))).toMatch(/isn't allowed/);
        expect(validateAttachment(fakeFile('noext', 10))).toMatch(/isn't allowed/);
        expect(validateAttachment(fakeFile('big.pdf', MAX_ATTACHMENT_BYTES + 1))).toMatch(/10 MB/);
        expect(validateAttachment(fakeFile('empty.txt', 0))).toMatch(/empty/);
    });

    it('allows videos up to 50 MB while other files stay at 10 MB', () => {
        expect(validateAttachment(fakeFile('demo.mp4', 30 * 1024 * 1024))).toBeNull();
        expect(validateAttachment(fakeFile('phone.MOV', MAX_VIDEO_BYTES))).toBeNull();
        expect(validateAttachment(fakeFile('screen.webm', 1000))).toBeNull();
        expect(validateAttachment(fakeFile('demo.mp4', MAX_VIDEO_BYTES + 1))).toMatch(/50 MB/);
        expect(validateAttachment(fakeFile('big.zip', 30 * 1024 * 1024))).toMatch(/10 MB/);
        expect(validateAttachment(fakeFile('clip.avi', 1000))).toMatch(/isn't allowed/);
        expect(ATTACHMENT_ACCEPT).toContain('.mp4');
        expect(ATTACHMENT_ACCEPT).toContain('.webm');
    });

    it('detects videos', () => {
        expect(isVideoName('clip.MP4')).toBe(true);
        expect(isVideoName('clip.mov')).toBe(true);
        expect(isVideoName('cat.png')).toBe(false);
    });

    it('detects images and extensions', () => {
        expect(fileExtension('a.b.JPEG?x=1')).toBe('jpeg');
        expect(isImageName('/media/chat_attachments/cat.webp')).toBe(true);
        expect(isImageName('report.pdf')).toBe(false);
        expect(ATTACHMENT_ACCEPT).toContain('.docx');
    });

    it('formats sizes and names', () => {
        expect(formatBytes(512)).toBe('512 B');
        expect(formatBytes(1536)).toBe('1.5 KB');
        expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB');
        expect(nameFromUrl('http://x/media/chat_attachments/my%20file.pdf')).toBe('my file.pdf');
    });
});
