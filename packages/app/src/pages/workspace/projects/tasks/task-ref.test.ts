import { parseTaskRef } from '@busypeople/app/pages/workspace/projects/tasks/task-ref';

import { describe, expect, it } from 'vitest';

describe('parseTaskRef', () => {
    it('reads task numbers', () => {
        expect(parseTaskRef('12345')).toEqual({
            kind: 'number',
            number: 12345,
        });
    });

    it('reads task ids from older links', () => {
        const id = '0190a5b2-7c3d-7e4f-8a9b-0c1d2e3f4a5b';
        expect(parseTaskRef(id)).toEqual({ id, kind: 'id' });
    });

    it('rejects anything else', () => {
        expect(parseTaskRef(undefined)).toBeNull();
        expect(parseTaskRef('0')).toBeNull();
        expect(parseTaskRef('012')).toBeNull();
        expect(parseTaskRef('12a')).toBeNull();
        expect(parseTaskRef('-3')).toBeNull();
    });
});
