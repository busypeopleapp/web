import { AnyNumber } from '@busypeople/lib/numbers/type';

/**
 * Formats a number to a short string like '0', '24' '12k', '1M'.
 * @param num - The number to format.
 */
export function formatShortNumber(num: AnyNumber): string {
    const b = BigInt(num);
    if (b < 1000) {
        return b.toString();
    }
    if (b < 1_000_000) {
        return (b / BigInt(1000)).toString() + 'k';
    }
    if (b < 1_000_000_000) {
        return (b / BigInt(1_000_000)).toString() + 'M';
    }
    return (b / BigInt(1_000_000_000)).toString() + 'G';
}

/**
 * Formats a byte count using binary (1024-based) units. Bytes are returned as
 * integers; larger units use one decimal place.
 *
 * @example
 *   formatBytes(0)         // '0 B'
 *   formatBytes(1023)      // '1023 B'
 *   formatBytes(1500)      // '1.5 KB'
 *   formatBytes(2 ** 30)   // '1.0 GB'
 *
 * @param bytes - The number of bytes to format. Negative inputs are formatted
 *                with the same logic but should generally be avoided by callers.
 */
export function formatBytes(bytes: AnyNumber): string {
    const b = typeof bytes === 'bigint' ? Number(bytes) : bytes;
    const abs = Math.abs(b);
    if (abs < 1024) return `${b} B`;
    if (abs < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
    if (abs < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
    if (abs < 1024 ** 4) return `${(b / 1024 ** 3).toFixed(1)} GB`;
    if (abs < 1024 ** 5) return `${(b / 1024 ** 4).toFixed(1)} TB`;
    return `${(b / 1024 ** 5).toFixed(1)} PB`;
}

/**
 * Formats a bit rate using decimal (1000-based) units, one decimal place from
 * kilobits up.
 *
 * @example
 *   formatBitRate(800)         // '800 bit/s'
 *   formatBitRate(4_200_000)   // '4.2 Mbit/s'
 *
 * @param bits - The number of bits per second.
 */
export function formatBitRate(bits: number): string {
    if (bits < 1000) return `${bits} bit/s`;
    if (bits < 1000 ** 2) return `${(bits / 1000).toFixed(1)} kbit/s`;
    if (bits < 1000 ** 3) return `${(bits / 1000 ** 2).toFixed(1)} Mbit/s`;
    return `${(bits / 1000 ** 3).toFixed(1)} Gbit/s`;
}
