import {
    defaultDeviceName,
    deviceNameSchema,
    groupDigits,
} from '@busypeople/app/pages/common/encryption/schema';

import { describe, expect, it } from 'vitest';

describe('defaultDeviceName', () => {
    it.each([
        [
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:128.0) Gecko/20100101 Firefox/128.0',
            'Firefox on macOS',
        ],
        [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
            'Edge on Windows',
        ],
        [
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
            'Safari on iPhone',
        ],
        [
            'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
            'Chrome on Android',
        ],
        ['curl/8.0', 'Browser'],
    ])('names %s', (agent, name) => {
        expect(defaultDeviceName(agent)).toBe(name);
    });
});

describe('deviceNameSchema', () => {
    it('trims and requires a name', () => {
        expect(deviceNameSchema.safeParse({ name: '  ' }).success).toBe(false);
        expect(deviceNameSchema.parse({ name: ' Laptop ' })).toEqual({
            name: 'Laptop',
        });
    });
});

describe('groupDigits', () => {
    it('splits into groups', () => {
        expect(groupDigits('123456789012', 4)).toBe('1234 5678 9012');
        expect(groupDigits('1234567', 5)).toBe('12345 67');
    });
});
