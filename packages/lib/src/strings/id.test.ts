import { fromString, random } from '@busypeople/lib/strings/id';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/strings/id', () => {
    describe.concurrent('fromString()', () => {
        it.concurrent('returns an ID from a valid v7 uuid', ({ expect }) => {
            const uuid = '019e542a-10e8-71a3-ab25-eeea24160364';
            const id = fromString(uuid);
            expect(id.str).to.be.equal(uuid);
        });

        it.concurrent('throws on empty string', ({ expect }) => {
            expect(() => fromString('')).toThrowError('invalid uuid');
        });

        it.concurrent('throws on invalid uuid', ({ expect }) => {
            expect(() => fromString('not-a-uuid')).toThrowError('invalid uuid');
        });

        it.concurrent('throws on non-v7 uuid', ({ expect }) => {
            // v4 uuid
            expect(() =>
                fromString('9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'),
            ).toThrowError('invalid uuid');
        });
    });

    describe.concurrent('random()', () => {
        it.concurrent('returns a valid ID', ({ expect }) => {
            const id = random();
            expect(id.str).to.be.a('string');
            expect(id.str).to.have.length(36);
        });

        it.concurrent('returns unique IDs', ({ expect }) => {
            const a = random();
            const b = random();
            expect(a.str).not.to.be.equal(b.str);
        });

        it.concurrent(
            'returns an ID that round-trips through fromString',
            ({ expect }) => {
                const id = random();
                const parsed = fromString(id.str);
                expect(parsed.str).to.be.equal(id.str);
            },
        );
    });
});
