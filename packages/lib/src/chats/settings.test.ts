import {
    DEFAULT_CHAT_SETTINGS,
    parseChatSettings,
} from '@busypeople/lib/chats/settings';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/chats/settings', () => {
    it.concurrent('keeps the defaults without settings', ({ expect }) => {
        expect(parseChatSettings([])).toEqual(DEFAULT_CHAT_SETTINGS);
    });

    it.concurrent('reads ints and bools', ({ expect }) => {
        expect(
            parseChatSettings([
                { key: 'chats.group.max_members', kind: 'int', value: '20' },
                { key: 'chats.private.enabled', kind: 'bool', value: 'false' },
                { key: 'chats.enabled', kind: 'bool', value: 'false' },
                {
                    key: 'chats.call.custom_backgrounds',
                    kind: 'bool',
                    value: 'false',
                },
                { key: 'other.setting', kind: 'int', value: '1' },
            ]),
        ).toEqual({
            ...DEFAULT_CHAT_SETTINGS,
            callCustomBackgrounds: false,
            enabled: false,
            groupMaxMembers: 20,
            privateEnabled: false,
        });
    });

    it.concurrent('keeps the default for unreadable values', ({ expect }) => {
        expect(
            parseChatSettings([
                { key: 'chats.message.max_length', kind: 'int', value: 'x' },
                { key: 'chats.private.enabled', kind: 'bool', value: 'yes' },
            ]),
        ).toEqual(DEFAULT_CHAT_SETTINGS);
    });
});
