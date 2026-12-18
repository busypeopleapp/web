import { ensureString } from '@busypeople/lib/strings/type';

import { describe, it } from 'vitest';

describe.concurrent('ensureString()', () => {
    describe.concurrent('ensureString()', () => {
        it.concurrent('gets string values', ({ expect }) => {
            expect(ensureString('')).to.be.equal('');
            expect(ensureString(Date.now().toString())).to.be.a('string');
        });

        it.concurrent('gets stringers', ({ expect }) => {
            expect(ensureString(12345)).to.be.equal('12345');
            expect(
                ensureString(
                    BigInt(Number.MAX_SAFE_INTEGER) *
                        BigInt(Number.MAX_SAFE_INTEGER),
                ),
            ).to.be.equal('81129638414606663681390495662081');
            expect(ensureString(undefined)).to.be.equal('');
            expect(ensureString(null)).to.be.equal('');
            expect(ensureString(new Date(12345))).to.contain('1970-01-01');
        });

        it.concurrent('not stringers returns [not a string]', ({ expect }) => {
            expect(ensureString({ a: 2 })).to.be.equal('[not a string]');
        });
    });
});
