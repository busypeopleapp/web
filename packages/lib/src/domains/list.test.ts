import {
    addDomains,
    joinDomains,
    parseDomains,
    splitDomains,
} from '@busypeople/lib/domains/list';

import { describe, it } from 'vitest';

describe.concurrent('domains list', () => {
    it.concurrent('parses a setting value', ({ expect }) => {
        expect(parseDomains('a.com, b.org,,')).toEqual(['a.com', 'b.org']);
        expect(parseDomains('')).toEqual([]);
        expect(parseDomains(null)).toEqual([]);
    });

    it.concurrent('joins with commas, empty for none', ({ expect }) => {
        expect(joinDomains(['a.com', 'b.org'])).toBe('a.com,b.org');
        expect(joinDomains([])).toBe('');
    });

    it.concurrent('splits what was typed or pasted', ({ expect }) => {
        expect(splitDomains(' A.com,@b.org\nc.net; d.io  ')).toEqual([
            'a.com',
            'b.org',
            'c.net',
            'd.io',
        ]);
        expect(splitDomains(' , ')).toEqual([]);
    });

    it.concurrent('adds each domain once, up to the limit', ({ expect }) => {
        expect(addDomains(['a.com'], ['b.org', 'a.com', 'b.org'])).toEqual([
            'a.com',
            'b.org',
        ]);
        expect(addDomains(['a.com'], ['b.org', 'c.net'], 2)).toEqual([
            'a.com',
            'b.org',
        ]);
    });
});
