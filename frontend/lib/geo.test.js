import { describe, expect, it, vi } from 'vitest';
import { detectCountry } from './geo';

const reply = (body, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) });

describe('detectCountry', () => {
    it('turns the country.is code into an English name', async () => {
        const fetchImpl = vi.fn().mockReturnValueOnce(reply({ ip: '1.2.3.4', country: 'BD' }));
        await expect(detectCountry({ fetchImpl })).resolves.toBe('Bangladesh');
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(fetchImpl).toHaveBeenCalledWith('https://api.country.is/', expect.objectContaining({ credentials: 'omit' }));
    });

    it('falls back to GeoJS when the first provider fails', async () => {
        const fetchImpl = vi
            .fn()
            .mockReturnValueOnce(reply({}, false))
            .mockReturnValueOnce(reply({ country: 'CA', name: 'Canada' }));
        await expect(detectCountry({ fetchImpl })).resolves.toBe('Canada');
        expect(fetchImpl).toHaveBeenLastCalledWith('https://get.geojs.io/v1/ip/country.json', expect.anything());
    });

    it('returns empty when every provider fails or answers nonsense', async () => {
        const fetchImpl = vi
            .fn()
            .mockReturnValueOnce(Promise.reject(new TypeError('offline')))
            .mockReturnValueOnce(reply({ country: 'not-a-code' }));
        await expect(detectCountry({ fetchImpl })).resolves.toBe('');
    });

    it('gives up on a provider after the timeout', async () => {
        const hang = (_url, { signal }) =>
            new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
        const fetchImpl = vi.fn(hang);
        await expect(detectCountry({ fetchImpl, timeoutMs: 20 })).resolves.toBe('');
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });
});
