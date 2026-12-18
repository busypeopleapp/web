import {
    isEmptyArray,
    isEmptyString,
    isNull,
    isNullOrUndefined,
    isNullOrUndefinedOrEmptyArray,
    isNullOrUndefinedOrEmptyString,
    isNullOrUndefinedOrZero,
    isUndefined,
    isZero,
} from '@busypeople/lib/assertions/empty';

import { describe, it } from 'vitest';

// The two tests marked with concurrent will be run in parallel
describe.concurrent('@busypeople/lib/assertions/empty', () => {
    describe.concurrent('isNull()', () => {
        it.concurrent('returns true if val is null', ({ expect }) => {
            expect(isNull(null)).to.be.true;
        });
        it.concurrent('returns false if val is not null', ({ expect }) => {
            expect(isNull(false)).to.be.false;
            expect(isNull(0)).to.be.false;
            expect(isNull(undefined)).to.be.false;
        });
    });

    describe.concurrent('isUndefined()', () => {
        it.concurrent('returns true if val is undefined', ({ expect }) => {
            expect(isUndefined(undefined)).to.be.true;
        });
        it.concurrent('returns false if val is not undefined', ({ expect }) => {
            expect(isUndefined(false)).to.be.false;
            expect(isUndefined(0)).to.be.false;
            expect(isUndefined(null)).to.be.false;
        });
    });

    describe.concurrent('isZero()', () => {
        it.concurrent('returns true if val is undefined', ({ expect }) => {
            expect(isZero(0)).to.be.true;
        });
        it.concurrent('returns false if val is not undefined', ({ expect }) => {
            expect(isZero(false)).to.be.false;
            expect(isZero(undefined)).to.be.false;
            expect(isZero(null)).to.be.false;
        });
    });

    describe.concurrent('isEmptyArray()', () => {
        it.concurrent('returns true if val is an empty array', ({ expect }) => {
            expect(isEmptyArray([])).to.be.true;
        });
        it.concurrent(
            'returns false if val is not an empty array',
            ({ expect }) => {
                expect(isEmptyArray(false)).to.be.false;
                expect(isEmptyArray(undefined)).to.be.false;
                expect(isEmptyArray(null)).to.be.false;
                expect(isEmptyArray([null])).to.be.false;
            },
        );
    });

    describe.concurrent('isEmptyString()', () => {
        it.concurrent(
            'returns true if val is an empty string',
            ({ expect }) => {
                expect(isEmptyString('')).to.be.true;
            },
        );
        it.concurrent(
            'returns false if val is not an empty string',
            ({ expect }) => {
                expect(isEmptyArray(false)).to.be.false;
                expect(isEmptyArray(undefined)).to.be.false;
                expect(isEmptyArray(null)).to.be.false;
                expect(isEmptyArray(' ')).to.be.false;
            },
        );
    });

    describe.concurrent('isNullOrUndefined()', () => {
        it.concurrent(
            'returns true if val is null or undefined',
            ({ expect }) => {
                expect(isNullOrUndefined(null)).to.be.true;
                expect(isNullOrUndefined(undefined)).to.be.true;
            },
        );
        it.concurrent(
            'returns false if val is not null or undefined',
            ({ expect }) => {
                expect(isNullOrUndefined(false)).to.be.false;
                expect(isNullOrUndefined(0)).to.be.false;
                expect(isNullOrUndefined('')).to.be.false;
                expect(isNullOrUndefined([])).to.be.false;
            },
        );
    });

    describe.concurrent('isNullOrUndefinedOrZero()', () => {
        it.concurrent(
            'returns true if val is null or undefined or zero',
            ({ expect }) => {
                expect(isNullOrUndefinedOrZero(null)).to.be.true;
                expect(isNullOrUndefinedOrZero(undefined)).to.be.true;
                expect(isNullOrUndefinedOrZero(0)).to.be.true;
                expect(isNullOrUndefinedOrZero(-0)).to.be.true;
            },
        );
        it.concurrent(
            'returns false if val is null or undefined or zero',
            ({ expect }) => {
                expect(isNullOrUndefinedOrZero(false)).to.be.false;
                expect(isNullOrUndefinedOrZero('')).to.be.false;
                expect(isNullOrUndefinedOrZero([])).to.be.false;
            },
        );
    });

    describe.concurrent('isNullOrUndefinedOrEmptyArray()', () => {
        it.concurrent(
            'returns true if val is null or undefined or an empty array',
            ({ expect }) => {
                expect(isNullOrUndefinedOrEmptyArray(null)).to.be.true;
                expect(isNullOrUndefinedOrEmptyArray(undefined)).to.be.true;
                expect(isNullOrUndefinedOrEmptyArray([])).to.be.true;
            },
        );
        it.concurrent(
            'returns false if val is null or undefined or an empty array',
            ({ expect }) => {
                expect(isNullOrUndefinedOrEmptyArray(false)).to.be.false;
                expect(isNullOrUndefinedOrEmptyArray('')).to.be.false;
                expect(isNullOrUndefinedOrEmptyArray(0)).to.be.false;
                expect(isNullOrUndefinedOrEmptyArray(-0)).to.be.false;
            },
        );
    });

    describe.concurrent('isNullOrUndefinedOrEmptyString()', () => {
        it.concurrent(
            'returns true if val is null or undefined or an empty string',
            ({ expect }) => {
                expect(isNullOrUndefinedOrEmptyString(null)).to.be.true;
                expect(isNullOrUndefinedOrEmptyString(undefined)).to.be.true;
                expect(isNullOrUndefinedOrEmptyString('')).to.be.true;
            },
        );
        it.concurrent(
            'returns false if val is null or undefined or an empty string',
            ({ expect }) => {
                expect(isNullOrUndefinedOrEmptyString(false)).to.be.false;
                expect(isNullOrUndefinedOrEmptyString([])).to.be.false;
                expect(isNullOrUndefinedOrEmptyString(0)).to.be.false;
                expect(isNullOrUndefinedOrEmptyString(-0)).to.be.false;
            },
        );
    });
});
