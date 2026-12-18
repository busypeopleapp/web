import { createObjectUrlCache } from '@busypeople/lib/files/object-url-cache';

import { describe, expect, it, vi } from 'vitest';

const setup = (max: number) => {
    const load = vi.fn((key: string) => Promise.resolve(`blob:${key}`));
    const revoke = vi.fn();
    return { cache: createObjectUrlCache({ load, max, revoke }), load, revoke };
};

describe('object URL cache', () => {
    it('downloads each one once, shared', async () => {
        const { cache, load } = setup(10);
        await expect(cache.acquire('a/64')).resolves.toBe('blob:a/64');
        await expect(cache.acquire('a/64')).resolves.toBe('blob:a/64');
        expect(load).toHaveBeenCalledTimes(1);
    });

    it('drops the least recently used beyond its size, revoking them', async () => {
        const { cache, revoke } = setup(2);
        for (const key of ['a', 'b', 'c']) {
            await cache.acquire(key);
            cache.release(key);
        }
        expect(cache.size).toBe(2);
        expect(revoke).toHaveBeenCalledWith('blob:a');
    });

    it('never drops one still shown', async () => {
        const { cache, revoke } = setup(1);
        await cache.acquire('a');
        await cache.acquire('b');
        // Both shown: kept beyond the size.
        expect(cache.size).toBe(2);
        expect(revoke).not.toHaveBeenCalled();
        cache.release('a');
        expect(revoke).toHaveBeenCalledWith('blob:a');
    });

    it('tries a failed one again', async () => {
        const load = vi
            .fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue('blob:a');
        const cache = createObjectUrlCache({ load, max: 5, revoke: vi.fn() });
        await expect(cache.acquire('a')).rejects.toThrow('offline');
        cache.release('a');
        await expect(cache.acquire('a')).resolves.toBe('blob:a');
    });

    it('tells a loaded one at once', async () => {
        const { cache } = setup(5);
        expect(cache.peek('a')).toBeUndefined();
        await cache.acquire('a');
        expect(cache.peek('a')).toBe('blob:a');
    });
});
