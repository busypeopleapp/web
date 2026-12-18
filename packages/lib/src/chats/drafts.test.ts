import {
    draftChats,
    draftKey,
    noteDraft,
    onDraftsChange,
} from '@busypeople/lib/chats/drafts';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';

import { describe, expect, it, vi } from 'vitest';

describe('chat drafts', () => {
    it('keys a draft by user, chat and thread', () => {
        expect(draftKey('u', { chat: 'c' })).toBe('chat-draft:u:c');
        expect(draftKey('u', { chat: 'c', thread: 't' })).toBe(
            'chat-draft:u:c:t',
        );
    });

    it('lists the chats with a draft, in them or their threads', () => {
        const storage = new Storage(new MemoryStorage());
        const listener = vi.fn();
        const stop = onDraftsChange(listener);
        storage.set(draftKey('u', { chat: 'a' }), { picks: [], text: 'x' }, 60);
        noteDraft(storage, 'u', { chat: 'a' }, true);
        storage.set(
            draftKey('u', { chat: 'b', thread: 't' }),
            { picks: [], text: 'y' },
            60,
        );
        noteDraft(storage, 'u', { chat: 'b', thread: 't' }, true);
        // Noted again: nothing changes.
        noteDraft(storage, 'u', { chat: 'a' }, true);
        expect(listener).toHaveBeenCalledTimes(2);
        expect(draftChats(storage, 'u')).toEqual(new Set(['a', 'b']));
        expect(draftChats(storage, 'someone-else')).toEqual(new Set());

        // Sent, or forgotten meanwhile: left out.
        noteDraft(storage, 'u', { chat: 'a' }, false);
        storage.delete(draftKey('u', { chat: 'b', thread: 't' }));
        expect(draftChats(storage, 'u')).toEqual(new Set());
        expect(listener).toHaveBeenCalledTimes(3);
        stop();
    });
});
