import {
    approvedScopes,
    baseScope,
    grantsWrite,
    isScopeBlocked,
} from '@busypeople/lib/oauth/scopes';

import { describe, expect, it } from 'vitest';

describe('baseScope', () => {
    it('is the resource’s first scope', () => {
        expect(baseScope('mcp', ['mcp:write', 'mcp:read'])).toBe('mcp:read');
    });

    it('is the first one asked for, for an unknown resource', () => {
        expect(baseScope('files', ['files:list', 'files:get'])).toBe(
            'files:list',
        );
        expect(baseScope('files', [])).toBeUndefined();
    });
});

describe('approvedScopes', () => {
    const both = ['mcp:read', 'mcp:write'];

    it('approves what was chosen, in the order asked', () => {
        expect(
            approvedScopes(both, ['mcp:write', 'mcp:read'], 'mcp:read'),
        ).toEqual(both);
    });

    it('always keeps the base scope', () => {
        expect(approvedScopes(both, [], 'mcp:read')).toEqual(['mcp:read']);
    });

    it('never adds a scope that was not asked for', () => {
        expect(
            approvedScopes(['mcp:read'], ['mcp:read', 'mcp:write'], 'mcp:read'),
        ).toEqual(['mcp:read']);
    });

    it('drops a scope without the one it needs', () => {
        const all = ['mcp:read', 'mcp:write', 'mcp:invite'];
        expect(approvedScopes(all, all, 'mcp:read')).toEqual(all);
        expect(approvedScopes(all, ['mcp:write'], 'mcp:read')).toEqual(both);
        expect(approvedScopes(all, ['mcp:invite'], 'mcp:read')).toEqual([
            'mcp:read',
        ]);
        // Asked for without it: never given.
        expect(
            approvedScopes(
                ['mcp:read', 'mcp:invite'],
                ['mcp:invite'],
                'mcp:read',
            ),
        ).toEqual(['mcp:read']);
    });
});

describe('isScopeBlocked', () => {
    it('is true for inviting without writing only', () => {
        expect(isScopeBlocked('mcp:invite', ['mcp:read'])).toBe(true);
        expect(isScopeBlocked('mcp:invite', ['mcp:read', 'mcp:write'])).toBe(
            false,
        );
        expect(isScopeBlocked('mcp:write', [])).toBe(false);
        expect(isScopeBlocked('files:put', [])).toBe(false);
    });
});

describe('grantsWrite', () => {
    it('is false with the base scope alone', () => {
        expect(grantsWrite(['mcp:read'], 'mcp:read')).toBe(false);
        expect(grantsWrite([], 'mcp:read')).toBe(false);
    });

    it('is true with any scope beyond the base one', () => {
        expect(grantsWrite(['mcp:read', 'mcp:write'], 'mcp:read')).toBe(true);
    });
});
