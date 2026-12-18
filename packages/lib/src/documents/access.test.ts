import {
    hasAccess,
    principalKey,
    principalNeedsId,
    toAccessInput,
} from '@busypeople/lib/documents/access';

import { describe, expect, it } from 'vitest';

describe('hasAccess', () => {
    it('includes the levels before it', () => {
        expect(hasAccess('manage', 'edit')).toBe(true);
        expect(hasAccess('edit', 'edit')).toBe(true);
        expect(hasAccess('comment', 'view')).toBe(true);
    });

    it('excludes the levels after it', () => {
        expect(hasAccess('view', 'comment')).toBe(false);
        expect(hasAccess('edit', 'manage')).toBe(false);
    });

    it('gives nothing for an unknown or missing level', () => {
        expect(hasAccess('owner', 'view')).toBe(false);
        expect(hasAccess(undefined, 'view')).toBe(false);
        expect(hasAccess(null, 'view')).toBe(false);
    });
});

describe('principalNeedsId', () => {
    it('is false for everyone in the workspace and its admins', () => {
        expect(principalNeedsId('workspace_members')).toBe(false);
        expect(principalNeedsId('workspace_admins')).toBe(false);
    });

    it('is true for the others', () => {
        expect(principalNeedsId('user')).toBe(true);
        expect(principalNeedsId('project_admins')).toBe(true);
    });
});

describe('principalKey', () => {
    it('tells principals and ids apart', () => {
        expect(principalKey({ principal: 'user', principal_id: 'a' })).not.toBe(
            principalKey({ principal: 'group', principal_id: 'a' }),
        );
        expect(principalKey({ principal: 'workspace_members' })).toBe(
            principalKey({
                principal: 'workspace_members',
                principal_id: null,
            }),
        );
    });
});

describe('toAccessInput', () => {
    it('sends back the direct entries only, without ids where none go', () => {
        expect(
            toAccessInput([
                {
                    id: '1',
                    level: 'edit',
                    principal: 'user',
                    principal_id: 'u',
                    source: 'direct',
                },
                {
                    id: '2',
                    level: 'view',
                    principal: 'workspace_members',
                    principal_id: null,
                    source: 'direct',
                },
                {
                    id: '3',
                    level: 'edit',
                    principal: 'project_members',
                    principal_id: 'p',
                    source: 'system',
                },
                {
                    id: '4',
                    level: 'view',
                    principal: 'project_members',
                    principal_id: 'p',
                    source: 'project_link',
                },
            ]),
        ).toEqual([
            { level: 'edit', principal: 'user', principal_id: 'u' },
            { level: 'view', principal: 'workspace_members' },
        ]);
    });
});
