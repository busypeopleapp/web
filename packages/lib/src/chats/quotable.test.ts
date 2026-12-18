import { canQuoteChat, canQuoteMessage } from '@busypeople/lib/chats/quotable';

import { describe, expect, it } from 'vitest';

describe('quotable messages', () => {
    it('quotes public and closed chats only', () => {
        expect(canQuoteChat({ visibility: 'public' })).toBe(true);
        expect(canQuoteChat({ visibility: 'closed' })).toBe(true);
        expect(canQuoteChat({ visibility: 'private' })).toBe(false);
        expect(canQuoteChat({ mls_epoch: 3, visibility: 'public' })).toBe(
            false,
        );
        expect(canQuoteChat(undefined)).toBe(false);
    });

    it('never quotes an encrypted message', () => {
        const chat = { visibility: 'public' };
        expect(canQuoteMessage({ chat, kind: 'text' })).toBe(true);
        expect(canQuoteMessage({ chat, encrypted: true })).toBe(false);
        expect(canQuoteMessage({ chat, kind: 'encrypted' })).toBe(false);
        expect(
            canQuoteMessage({ chat: { visibility: 'private' }, kind: 'text' }),
        ).toBe(false);
    });

    it('never quotes what the server says is private', () => {
        expect(canQuoteMessage({ private: true })).toBe(false);
    });

    it('takes the chat known apart', () => {
        expect(
            canQuoteMessage({ kind: 'text' }, { visibility: 'public' }),
        ).toBe(true);
        expect(canQuoteMessage({ kind: 'text' }, null)).toBe(false);
    });
});
