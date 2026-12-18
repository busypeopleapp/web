import { getDate, getDateTime } from '@busypeople/lib/time/parse';

import { DateTime } from 'luxon';
import { describe, it } from 'vitest';

const hereTZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe.concurrent('@busypeople/lib/time/parse', () => {
    describe.concurrent('getDateTime()', () => {
        it.concurrent('handles unix epochs', ({ expect }) => {
            const res = getDateTime(387205200000);
            expect(res).to.not.be.null;
            expect(res).to.be.instanceOf(DateTime);
            expect(res?.toUnixInteger()).to.equal(387205200);
            expect(res?.zone.name).to.equal(hereTZ);
        });

        it.concurrent('handles a Date', ({ expect }) => {
            const res = getDateTime(new Date(387205200000));
            expect(res).to.not.be.null;
            expect(res).to.be.instanceOf(DateTime);
            expect(res?.toUnixInteger()).to.equal(387205200);
            expect(res?.zone.name).to.equal(hereTZ);
        });

        it.concurrent('handles a DateTime', ({ expect }) => {
            const res = getDateTime(DateTime.fromMillis(387205200001));
            expect(res).to.not.be.null;
            expect(res).to.be.instanceOf(DateTime);
            expect(res?.toUnixInteger()).to.equal(387205200);
            expect(res?.zone.name).to.equal(hereTZ);
        });

        it.concurrent('handles a ISO-8601 date', ({ expect }) => {
            const res = getDateTime('1982-04-09T15:12:00+00:00');
            expect(res).to.not.be.null;
            expect(res).to.be.instanceOf(DateTime);
            expect(res?.toUnixInteger()).to.equal(387213120);
            expect(res?.zone.name).to.equal(hereTZ);
        });

        it.concurrent('returns null for invalid output', ({ expect }) => {
            const res = getDateTime('kaboom rico ?');
            expect(res).to.be.null;
        });

        it.concurrent('sets the required timezone if valid', ({ expect }) => {
            const res = getDateTime(new Date(387205200000), 'Europe/Paris');
            expect(res).to.not.be.null;
            expect(res).to.be.instanceOf(DateTime);
            expect(res?.toUnixInteger()).to.equal(387205200);
            expect(res?.zone.name).to.equal('Europe/Paris');
        });

        it.concurrent('keeps the original timezone', ({ expect }) => {
            const res = getDateTime(
                DateTime.fromMillis(387205200001).setZone('Europe/Paris'),
            );
            expect(res).to.not.be.null;
            expect(res).to.be.instanceOf(DateTime);
            expect(res?.toUnixInteger()).to.equal(387205200);
            expect(res?.zone.name).to.equal('Europe/Paris');
        });

        it.concurrent(
            'keeps the original timezone if specified one is invalid',
            ({ expect }) => {
                const res = getDateTime(
                    DateTime.fromMillis(387205200001).setZone('Europe/Paris'),
                    'yes, rico, kaboom',
                );
                expect(res).to.not.be.null;
                expect(res).to.be.instanceOf(DateTime);
                expect(res?.toUnixInteger()).to.equal(387205200);
                expect(res?.zone.name).to.equal('Europe/Paris');
            },
        );
    });

    describe.concurrent('getDate()', () => {
        it.concurrent('returns a Date', ({ expect }) => {
            expect(getDate(new Date(387205200000))).to.be.an.instanceOf(Date);
        });

        it.concurrent('returns the valid Date', ({ expect }) => {
            const res = getDate(
                DateTime.fromMillis(387205200001).setZone('Europe/Paris'),
            );
            expect(res).to.not.be.null;
            expect(res?.getTime()).to.equal(387205200001);
        });

        it.concurrent('returns null on error', ({ expect }) => {
            const res = getDate('');
            expect(res).to.be.null;
        });
    });
});
