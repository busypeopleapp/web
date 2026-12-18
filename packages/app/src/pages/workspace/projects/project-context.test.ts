import {
    isUUID,
    replacePathSegment,
} from '@busypeople/app/pages/workspace/projects/project-context';

import { describe, expect, it } from 'vitest';

describe('isUUID', () => {
    it('tells ids from slugs', () => {
        expect(isUUID('0190a5b2-7c3d-7e4f-8a9b-0c1d2e3f4a5b')).toBe(true);
        expect(isUUID('my-project')).toBe(false);
        expect(isUUID('0190a5b2')).toBe(false);
    });
});

describe('replacePathSegment', () => {
    it('replaces one segment and keeps the rest', () => {
        expect(
            replacePathSegment('/projects/abc/tasks/t1', 1, 'my-project'),
        ).toBe('/projects/my-project/tasks/t1');
        expect(replacePathSegment('/projects/p/boards/b', 3, 'sprint')).toBe(
            '/projects/p/boards/sprint',
        );
    });
});
