import {
    type IConfigSetting,
    MASK,
    maskConfig,
    parseConfig,
    revealConfig,
    serializeConfig,
} from '@busypeople/app/pages/admin/settings/config-file';

import { describe, it } from 'vitest';

const settings: IConfigSetting[] = [
    {
        category: 'common',
        default: '',
        key: 'common.domain',
        title: 'Application domain',
        type: 'string',
        value: 'local.busypeople.app',
    },
    {
        category: 'auth',
        default: '10',
        key: 'auth.password.min_length',
        title: 'Minimum password length',
        type: 'uint8',
        value: '12',
    },
    {
        category: 'auth',
        default: 'false',
        key: 'auth.signup',
        title: 'Allow sign-ups',
        type: 'bool',
        value: 'true',
    },
    {
        category: 'mailing',
        default: '',
        key: 'mailing.smtp_password',
        sensitive: true,
        title: 'SMTP password',
        type: 'string',
        value: 'secret',
    },
];

const file = serializeConfig(settings, {
    categories: [
        { key: 'auth', title: 'Authentication' },
        { key: 'common', title: 'Common' },
    ],
    comment: (s) => s.title,
    header: ['Instance settings'],
});

describe.concurrent('@busypeople/app/pages/admin/settings/config-file', () => {
    it.concurrent('writes sections, comments and values', ({ expect }) => {
        expect(file).toBe(
            [
                '# Instance settings',
                '',
                '# ── Authentication ──',
                '',
                '# Minimum password length',
                'auth.password.min_length = 12',
                '',
                '# Allow sign-ups',
                'auth.signup = true',
                '',
                '# ── Common ──',
                '',
                '# Application domain',
                'common.domain = "local.busypeople.app"',
                '',
                // Not in the categories given: last, under its key.
                '# ── mailing ──',
                '',
                '# SMTP password',
                `mailing.smtp_password = "${MASK}"`,
                '',
            ].join('\n'),
        );
    });

    it.concurrent('reads back without changes', ({ expect }) => {
        expect(parseConfig(file, settings)).toEqual({
            changes: [],
            problems: [],
        });
    });

    it.concurrent(
        'reads the changed values, with their lines',
        ({ expect }) => {
            const text = file
                .replace('auth.signup = true', 'auth.signup = false # closed')
                .replace(`"${MASK}"`, JSON.stringify('new "secret"'));
            expect(parseConfig(text, settings).changes).toEqual([
                { key: 'auth.signup', line: 9, value: 'false' },
                {
                    key: 'mailing.smtp_password',
                    line: 19,
                    value: 'new "secret"',
                },
            ]);
        },
    );

    it.concurrent('reads keys with several dots whole', ({ expect }) => {
        // The server splits a full key at its first dot only: the key of
        // `auth.password.min_length` is `password.min_length`.
        expect(
            parseConfig('auth.password.min_length = 14\n', settings),
        ).toEqual({
            changes: [
                { key: 'auth.password.min_length', line: 1, value: '14' },
            ],
            problems: [],
        });
        expect(parseConfig('auth.password = 14\n', settings).problems).toEqual([
            { key: 'auth.password', kind: 'unknown', line: 1 },
        ]);
    });

    it.concurrent('leaves out settings not in the file', ({ expect }) => {
        expect(parseConfig('auth.signup = true\n', settings)).toEqual({
            changes: [],
            problems: [],
        });
    });

    it.concurrent('reports bad lines and keys', ({ expect }) => {
        const text = [
            'not a setting',
            'nope.key = 1',
            'auth.signup = false',
            'auth.signup = true',
            'auth.password.min_length = 999',
            'common.domain = "unclosed',
        ].join('\n');
        const { changes, problems } = parseConfig(text, settings);
        expect(changes).toEqual([
            { key: 'auth.signup', line: 3, value: 'false' },
        ]);
        expect(problems.map(({ detail: _, ...p }) => p)).toEqual([
            { kind: 'syntax', line: 1 },
            { key: 'nope.key', kind: 'unknown', line: 2 },
            { key: 'auth.signup', kind: 'duplicate', line: 4 },
            { key: 'auth.password.min_length', kind: 'invalid', line: 5 },
            { kind: 'syntax', line: 6 },
        ]);
        expect(problems[3]?.detail).toBeTruthy();
    });

    it.concurrent('writes out the secrets asked for', ({ expect }) => {
        const revealed = revealConfig(
            file,
            new Map([['mailing.smtp_password', 'p$ss "1"']]),
        );
        expect(revealed).toContain('mailing.smtp_password = "p$ss \\"1\\""');
        expect(revealed).not.toContain(MASK);
        // Read back: a change of the secret, nothing else.
        expect(parseConfig(revealed, settings).changes).toEqual([
            { key: 'mailing.smtp_password', line: 19, value: 'p$ss "1"' },
        ]);
    });

    it.concurrent('masks the secrets again, unless changed', ({ expect }) => {
        const secrets = new Map([['mailing.smtp_password', 'secret']]);
        expect(maskConfig(revealConfig(file, secrets), secrets)).toBe(file);
        const changed = revealConfig(file, secrets).replace(
            '"secret"',
            '"other"',
        );
        expect(maskConfig(changed, secrets)).toBe(changed);
    });
});
