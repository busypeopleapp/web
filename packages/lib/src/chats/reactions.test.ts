import {
    foldReactions,
    type ISealedReaction,
} from '@busypeople/lib/chats/reactions';

import { describe, it } from 'vitest';

type M = {
    id: string;
    reaction?: ISealedReaction & { user: string };
    reactions?: { emoji: string; users: string[] }[];
};

const fold = (messages: M[]) =>
    foldReactions(messages, (m) => m.reaction ?? null);

describe.concurrent('@busypeople/lib/chats/reactions', () => {
    it.concurrent(
        'folds reactions into their message, in order',
        ({ expect }) => {
            const shown = fold([
                { id: 'a' },
                {
                    id: 'r1',
                    reaction: {
                        emoji: '👍',
                        message: 'a',
                        on: true,
                        user: 'u1',
                    },
                },
                { id: 'b' },
                {
                    id: 'r2',
                    reaction: {
                        emoji: '👍',
                        message: 'a',
                        on: true,
                        user: 'u2',
                    },
                },
                {
                    id: 'r3',
                    reaction: {
                        emoji: '🎉',
                        message: 'a',
                        on: true,
                        user: 'u1',
                    },
                },
                {
                    id: 'r4',
                    reaction: {
                        emoji: '🎉',
                        message: 'a',
                        on: false,
                        user: 'u1',
                    },
                },
            ]);
            expect(shown.map((m) => m.id)).toEqual(['a', 'b']);
            expect(shown[0].reactions).toEqual([
                { emoji: '👍', users: ['u1', 'u2'] },
            ]);
            expect(shown[1].reactions).toBeUndefined();
        },
    );

    it.concurrent('agrees with a reaction already shown here', ({ expect }) => {
        const shown = fold([
            { id: 'a', reactions: [{ emoji: '👍', users: ['me'] }] },
            {
                id: 'r',
                reaction: { emoji: '👍', message: 'a', on: true, user: 'me' },
            },
        ]);
        expect(shown[0].reactions).toEqual([{ emoji: '👍', users: ['me'] }]);
    });

    it.concurrent('drops reactions to messages not loaded', ({ expect }) => {
        expect(
            fold([
                {
                    id: 'r',
                    reaction: {
                        emoji: '👍',
                        message: 'x',
                        on: true,
                        user: 'u',
                    },
                },
            ]),
        ).toEqual([]);
    });
});
