import {
    countLicences,
    filterLicences,
    licenceIds,
    type LicenceOrigin,
    mergeLicences,
} from '@busypeople/lib/licences/list';
import type { ILicence } from '@busypeople/lib/licences/types';

import { describe, it } from 'vitest';

const licence = (name: string, changes: Partial<ILicence> = {}): ILicence => ({
    licence: 'MIT',
    modification: '',
    name,
    source: '',
    text: 'The text',
    version: '1.0.0',
    ...changes,
});

describe.concurrent('@busypeople/lib/licences/list', () => {
    describe.concurrent('mergeLicences', () => {
        it.concurrent('sorts by name, whatever the case', ({ expect }) => {
            const list = mergeLicences([
                { licences: [licence('b'), licence('C')], origin: 'web' },
                { licences: [licence('A')], origin: 'server' },
            ]);
            expect(list.map((l) => [l.name, l.origins])).toEqual([
                ['A', ['server']],
                ['b', ['web']],
                ['C', ['web']],
            ]);
        });

        it.concurrent('has once a package both ship', ({ expect }) => {
            const list = mergeLicences([
                { licences: [licence('a')], origin: 'web' },
                {
                    licences: [
                        licence('a', { text: 'The text\n', version: 'v1.0.0' }),
                    ],
                    origin: 'server',
                },
            ]);
            expect(list).toHaveLength(1);
            expect(list[0].origins).toEqual(['web', 'server']);
        });

        it.concurrent.for<Partial<ILicence>>([
            { version: '2.0.0' },
            { text: 'Another text' },
            { licence: 'ISC' },
            { modification: 'Changed' },
        ])('keeps apart those that differ: %j', (changes, { expect }) => {
            expect(
                mergeLicences([
                    { licences: [licence('a')], origin: 'web' },
                    { licences: [licence('a', changes)], origin: 'server' },
                ]),
            ).toHaveLength(2);
        });
    });

    it.concurrent.for<[string, string[]]>([
        ['MIT', ['MIT']],
        [
            'Apache-2.0 AND BSD-3-Clause AND MIT',
            ['Apache-2.0', 'BSD-3-Clause', 'MIT'],
        ],
        ['(MPL-2.0 OR Apache-2.0)', ['MPL-2.0', 'Apache-2.0']],
        ['', []],
    ])('%j has the licences %j', ([expression, ids], { expect }) => {
        expect(licenceIds(expression)).toEqual(ids);
    });

    it.concurrent('counts the packages of each licence', ({ expect }) => {
        expect(
            countLicences([
                licence('a'),
                licence('b', { licence: 'MIT AND ISC' }),
            ]),
        ).toEqual([
            { count: 1, id: 'ISC' },
            { count: 2, id: 'MIT' },
        ]);
    });

    it.concurrent.for<[string, LicenceOrigin[], string[], string[]]>([
        ['', ['server', 'web'], [], ['mediapipe', 'pgx', 'React']],
        ['  ', ['web'], [], ['mediapipe', 'React']],
        ['', ['server'], [], ['pgx', 'React']],
        ['', [], [], []],
        ['react', ['server', 'web'], [], ['React']],
        ['apache', ['server', 'web'], [], ['mediapipe']],
        ['apache', ['server'], [], []],
        ['', ['server', 'web'], ['ISC'], ['mediapipe']],
        ['', ['server', 'web'], ['ISC', 'MIT'], ['mediapipe', 'pgx', 'React']],
        ['', ['server'], ['Apache-2.0'], []],
    ])(
        'filters %j from %j under %j',
        ([query, origins, ids, names], { expect }) => {
            const list = mergeLicences([
                {
                    licences: [
                        licence('React'),
                        licence('mediapipe', { licence: 'Apache-2.0 AND ISC' }),
                    ],
                    origin: 'web',
                },
                {
                    licences: [licence('pgx'), licence('React')],
                    origin: 'server',
                },
            ]);
            expect(
                filterLicences(list, { ids, origins, query }).map(
                    (l) => l.name,
                ),
            ).toEqual(names);
        },
    );
});
