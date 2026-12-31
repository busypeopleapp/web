import { botRefusal, refusalText } from '@busypeople/lib/chats/refusal';

import { describe, it } from 'vitest';

const refused = (type: string, fields: object = {}) => ({
    response: { data: { message: 'Kind of error', type, ...fields } },
});

describe('botRefusal', () => {
    it.concurrent('goes by the type of the error', ({ expect }) => {
        expect(botRefusal(refused('ButtonOver'))).toBe('over');
        expect(botRefusal(refused('FormOver'))).toBe('over');
        expect(botRefusal(refused('BotUnavailable'))).toBe('away');
        for (const other of [
            refused('Conflict', { details: ['this button is over'] }),
            refused('NotFound'),
            refused('NewerThanThisApp'),
            new Error('Network Error'),
            null,
        ]) {
            expect(botRefusal(other)).toBeNull();
        }
    });
});

describe('refusalText', () => {
    it.concurrent('is the detail, else the message', ({ expect }) => {
        expect(
            refusalText(refused('Conflict', { details: ['it moved'] })),
        ).toBe('It moved');
        expect(refusalText(refused('Conflict', { details: [' '] }))).toBe(
            'Kind of error',
        );
        expect(refusalText(refused('Conflict'))).toBe('Kind of error');
        expect(
            refusalText(refused('NewerThanThisApp', { details: ['new'] })),
        ).toBe('New');
    });

    it.concurrent('is null when the server said nothing', ({ expect }) => {
        for (const error of [
            undefined,
            null,
            new Error('Network Error'),
            { response: { data: '<html>' } },
            { response: { data: { message: '' } } },
        ]) {
            expect(refusalText(error)).toBeNull();
        }
    });
});
