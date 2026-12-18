import { statusGraphIssues } from '@busypeople/app/pages/workspace/projects/status-graph-schema';
import type { IStatusGraphEntry } from '@busypeople/app/pages/workspace/projects/status-graph-schema';

import { describe, it } from 'vitest';

const status = (
    id: string,
    name: string,
    more: Partial<IStatusGraphEntry> = {},
): IStatusGraphEntry => ({ color: '', id, name, reachable: true, ...more });

const reasons = (statuses: IStatusGraphEntry[]) =>
    statusGraphIssues(statuses).map(({ field, id, reason }) => ({
        field,
        id,
        reason,
    }));

describe.concurrent(
    '@busypeople/app/pages/workspace/projects/status-graph-schema',
    () => {
        it.concurrent('accepts a valid graph', ({ expect }) => {
            expect(
                statusGraphIssues([
                    status('a', 'Doing', { color: '#ff0000' }),
                    status('b', 'Review'),
                ]),
            ).toEqual([]);
        });

        it.concurrent('requires a name that is not blank', ({ expect }) => {
            expect(reasons([status('a', '  ')])).toEqual([
                { field: 'name', id: 'a', reason: 'blank' },
            ]);
        });

        it.concurrent(
            'flags the second status with the same name, trimmed and ignoring case',
            ({ expect }) => {
                expect(
                    reasons([status('a', 'Doing'), status('b', ' doing ')]),
                ).toEqual([{ field: 'name', id: 'b', reason: 'duplicate' }]);
            },
        );

        it.concurrent('requires every status to be reachable', ({ expect }) => {
            expect(
                reasons([status('a', 'Doing', { reachable: false })]),
            ).toEqual([{ field: 'reachable', id: 'a', reason: 'unreachable' }]);
        });

        it.concurrent(
            'applies the API limits to the name and color',
            ({ expect }) => {
                expect(
                    reasons([
                        status('a', 'a'.repeat(65), {
                            color: 'c'.repeat(33),
                        }),
                    ]),
                ).toEqual([
                    { field: 'name', id: 'a', reason: 'invalid' },
                    { field: 'color', id: 'a', reason: 'invalid' },
                ]);
                expect(
                    statusGraphIssues([status('a', 'a'.repeat(64))]),
                ).toEqual([]);
            },
        );

        it.concurrent(
            'lists the errors in graph order, with their messages',
            ({ expect }) => {
                const issues = statusGraphIssues([
                    status('a', 'Doing', { reachable: false }),
                    status('b', ''),
                ]);
                expect(issues.map((i) => i.id)).toEqual(['a', 'b']);
                expect(issues.every((i) => i.message !== '')).toBe(true);
            },
        );
    },
);
