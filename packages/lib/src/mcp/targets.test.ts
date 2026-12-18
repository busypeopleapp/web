import { mcpTargetPath } from '@busypeople/lib/mcp/targets';

import { describe, expect, it } from 'vitest';

describe('mcpTargetPath', () => {
    it('has no page without a target', () => {
        expect(mcpTargetPath(null)).toBeNull();
    });

    it.each([
        ['project', '/projects/p1'],
        ['project_group', '/project-groups/p1'],
        ['document', '/docs/p1'],
        ['calendar', '/calendar/p1'],
        ['channel', '/chats/p1'],
        ['notification', '/notifications'],
    ])('links a %s', (type, path) => {
        expect(mcpTargetPath({ id: 'p1', label: 'x', type })).toBe(path);
    });

    it.each(['task', 'event', 'message', 'unknown'])(
        'has no page for a %s (its parent is unknown)',
        (type) => {
            expect(mcpTargetPath({ id: 'p1', label: 'x', type })).toBeNull();
        },
    );

    it('encodes the id', () => {
        expect(mcpTargetPath({ id: 'a/b', label: 'x', type: 'document' })).toBe(
            '/docs/a%2Fb',
        );
    });
});
