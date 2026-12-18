import { parseProjectGroupEvent } from '@busypeople/lib/projects/group-events';

import { describe, it } from 'vitest';

const frame = (
    data: unknown,
    workspace = 'w1',
    type = 'project_group.event',
) => ({ data, type, workspace });

describe.concurrent('@busypeople/lib/projects/group-events', () => {
    it.concurrent(
        'reads a creation, a change, a deletion, a labels and a statuses change',
        ({ expect }) => {
            for (const type of [
                'project_group.created',
                'project_group.updated',
                'project_group.deleted',
                'labels.changed',
                'statuses.changed',
            ] as const) {
                expect(
                    parseProjectGroupEvent(frame({ group: 'g1', type }), 'w1'),
                ).toEqual({ group: 'g1', type });
            }
        },
    );

    it.concurrent('reads a member change with its user', ({ expect }) => {
        expect(
            parseProjectGroupEvent(
                frame({
                    data: { user: 'u1' },
                    group: 'g1',
                    type: 'project_group.members.changed',
                }),
                'w1',
            ),
        ).toEqual({
            group: 'g1',
            type: 'project_group.members.changed',
            user: 'u1',
        });
    });

    it.concurrent('leaves out other frames', ({ expect }) => {
        const updated = { group: 'g1', type: 'project_group.updated' };
        // Another workspace, another frame.
        expect(parseProjectGroupEvent(frame(updated, 'w2'), 'w1')).toBeNull();
        expect(
            parseProjectGroupEvent(frame(updated, 'w1', 'project.event'), 'w1'),
        ).toBeNull();
        // Unknown type, no group, a member change without its user.
        expect(
            parseProjectGroupEvent(
                frame({ group: 'g1', type: 'project_group.renamed' }),
                'w1',
            ),
        ).toBeNull();
        expect(
            parseProjectGroupEvent(
                frame({ type: 'project_group.updated' }),
                'w1',
            ),
        ).toBeNull();
        expect(
            parseProjectGroupEvent(
                frame({ group: 'g1', type: 'project_group.members.changed' }),
                'w1',
            ),
        ).toBeNull();
        expect(parseProjectGroupEvent(frame(undefined), 'w1')).toBeNull();
    });
});
