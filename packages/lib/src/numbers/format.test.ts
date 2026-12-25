import {
    formatBitRate,
    formatBytes,
    formatShortNumber,
} from '@busypeople/lib/numbers/format';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/numbers/format', () => {
    describe.concurrent('formatShortNumber()', () => {
        it.concurrent('formats numbers below 1000 as-is', ({ expect }) => {
            expect(formatShortNumber(0)).toBe('0');
            expect(formatShortNumber(1)).toBe('1');
            expect(formatShortNumber(24)).toBe('24');
            expect(formatShortNumber(999)).toBe('999');
        });

        it.concurrent('formats thousands with k suffix', ({ expect }) => {
            expect(formatShortNumber(1000)).toBe('1k');
            expect(formatShortNumber(1500)).toBe('1k');
            expect(formatShortNumber(12_000)).toBe('12k');
            expect(formatShortNumber(999_999)).toBe('999k');
        });

        it.concurrent('formats millions with M suffix', ({ expect }) => {
            expect(formatShortNumber(1_000_000)).toBe('1M');
            expect(formatShortNumber(5_500_000)).toBe('5M');
            expect(formatShortNumber(999_999_999)).toBe('999M');
        });

        it.concurrent('formats billions with G suffix', ({ expect }) => {
            expect(formatShortNumber(1_000_000_000)).toBe('1G');
            expect(formatShortNumber(42_000_000_000)).toBe('42G');
        });

        it.concurrent('accepts bigint values', ({ expect }) => {
            expect(formatShortNumber(BigInt(500))).toBe('500');
            expect(formatShortNumber(BigInt(5000))).toBe('5k');
            expect(formatShortNumber(BigInt(5_000_000))).toBe('5M');
            expect(formatShortNumber(BigInt(5_000_000_000))).toBe('5G');
        });
    });

    describe.concurrent('formatBytes()', () => {
        it.concurrent('formats values below 1024 as bytes', ({ expect }) => {
            expect(formatBytes(0)).toBe('0 B');
            expect(formatBytes(1)).toBe('1 B');
            expect(formatBytes(512)).toBe('512 B');
            expect(formatBytes(1023)).toBe('1023 B');
        });

        it.concurrent('formats kibibytes with one decimal', ({ expect }) => {
            expect(formatBytes(1024)).toBe('1.0 KB');
            expect(formatBytes(1536)).toBe('1.5 KB');
            expect(formatBytes(1024 * 1024 - 1)).toBe('1024.0 KB');
        });

        it.concurrent('formats mebibytes with one decimal', ({ expect }) => {
            expect(formatBytes(1024 ** 2)).toBe('1.0 MB');
            expect(formatBytes(1.5 * 1024 ** 2)).toBe('1.5 MB');
            expect(formatBytes(500 * 1024 ** 2)).toBe('500.0 MB');
        });

        it.concurrent('formats gibibytes with one decimal', ({ expect }) => {
            expect(formatBytes(1024 ** 3)).toBe('1.0 GB');
            expect(formatBytes(2.5 * 1024 ** 3)).toBe('2.5 GB');
        });

        it.concurrent('formats tebibytes with one decimal', ({ expect }) => {
            expect(formatBytes(1024 ** 4)).toBe('1.0 TB');
            expect(formatBytes(3 * 1024 ** 4)).toBe('3.0 TB');
        });

        it.concurrent('formats pebibytes with one decimal', ({ expect }) => {
            expect(formatBytes(1024 ** 5)).toBe('1.0 PB');
            expect(formatBytes(4.2 * 1024 ** 5)).toBe('4.2 PB');
        });

        it.concurrent(
            'rounds at the unit boundary using one decimal',
            ({ expect }) => {
                // Right below 1 KB stays in B; right above crosses to KB.
                expect(formatBytes(1023)).toBe('1023 B');
                expect(formatBytes(1024)).toBe('1.0 KB');
            },
        );

        it.concurrent('accepts bigint values', ({ expect }) => {
            expect(formatBytes(BigInt(0))).toBe('0 B');
            expect(formatBytes(BigInt(1024))).toBe('1.0 KB');
            expect(formatBytes(BigInt(5 * 1024 ** 3))).toBe('5.0 GB');
        });
    });

    it.concurrent('formats bit rates in decimal units', ({ expect }) => {
        expect(formatBitRate(0)).toBe('0 bit/s');
        expect(formatBitRate(1500)).toBe('1.5 kbit/s');
        expect(formatBitRate(4_200_000)).toBe('4.2 Mbit/s');
        expect(formatBitRate(1_000_000_000)).toBe('1.0 Gbit/s');
    });
});
