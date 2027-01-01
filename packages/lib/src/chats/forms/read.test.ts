import { type IForm, readForm } from '@busypeople/lib/chats/forms/read';

import { describe, it } from 'vitest';

const text = (en: string) => ({ en_US: en });

/** The icons read from a form whose two buttons have this one. */
function iconsOf(icon: unknown) {
    const form: IForm | null = readForm({
        groups: [
            {
                items: [
                    { icon, id: 'send', label: text('Send'), type: 'submit' },
                    { icon, type: 'cancel' },
                ],
            },
        ],
        title: text('Form'),
        version: 1,
    });
    return form?.groups[0].items.map((item) =>
        item.type === 'submit' || item.type === 'cancel' ? item.icon : null,
    );
}

describe('the icons of the buttons of a form', () => {
    it.concurrent('are on the left unless they say right', ({ expect }) => {
        const left = { name: 'bot', position: 'left' };
        const right = { name: 'bot', position: 'right' };
        expect(iconsOf({ name: 'bot' })).toEqual([left, left]);
        expect(iconsOf(left)).toEqual([left, left]);
        expect(iconsOf(right)).toEqual([right, right]);
        expect(iconsOf({ name: 'bot', position: 'top' })).toEqual([left, left]);
    });

    it.concurrent('never make it unreadable', ({ expect }) => {
        for (const icon of [undefined, null, 'bot', {}, { name: 'Bot' }]) {
            expect(iconsOf(icon)).toEqual([undefined, undefined]);
        }
    });
});
