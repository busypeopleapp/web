import { isDateTimeValue } from '@busypeople/lib/assertions/time';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

// The two tests marked with concurrent will be run in parallel
describe.concurrent('@busypeople/lib/assertions/time', () => {
    describe.concurrent('isNull()', () => {
        it.concurrent('returns true if val is a time value', ({ expect }) => {
            expect(isDateTimeValue(new Date())).to.be.true;
            expect(isDateTimeValue(DateTime.now())).to.be.true;
            expect(isDateTimeValue(123456789)).to.be.true;
            expect(isDateTimeValue('1982-04-09')).to.be.true;
            expect(isDateTimeValue('1982-04-09T15:12:00+00:00')).to.be.true;
        });
        it.concurrent(
            'returns false if val is not a time value',
            ({ expect }) => {
                expect(isDateTimeValue(false)).to.be.false;
                expect(isDateTimeValue('kaboom')).to.be.false;
                expect(isDateTimeValue(BigInt(1))).to.be.false;
            },
        );
    });
});
