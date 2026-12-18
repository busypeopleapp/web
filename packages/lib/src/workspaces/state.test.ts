import { parseWorkspaceState } from '@busypeople/lib/workspaces/state';

import { describe, it } from 'vitest';

describe('parseWorkspaceState', () => {
    it.concurrent('keeps the known states', ({ expect }) => {
        expect(parseWorkspaceState('active')).toBe('active');
        expect(parseWorkspaceState('read_only')).toBe('read_only');
        expect(parseWorkspaceState('locked')).toBe('locked');
    });

    it.concurrent('reads anything else as active', ({ expect }) => {
        expect(parseWorkspaceState(undefined)).toBe('active');
        expect(parseWorkspaceState('')).toBe('active');
        expect(parseWorkspaceState('frozen')).toBe('active');
        expect(parseWorkspaceState(3)).toBe('active');
    });
});
