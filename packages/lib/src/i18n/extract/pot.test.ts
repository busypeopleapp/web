import {
    generatePot,
    generatePotByDomain,
} from '@busypeople/lib/i18n/extract/pot';
import { DEFAULT_DOMAIN } from '@busypeople/lib/i18n/extract/types';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/i18n/extract/pot', () => {
    describe.concurrent('header', () => {
        it.concurrent('produces a valid header', ({ expect }) => {
            const output = generatePot([]);
            expect(output).toContain('Content-Type: text/plain; charset=UTF-8');
            expect(output).toContain('msgid ""');
            expect(output).toContain('msgstr ""');
        });
    });

    describe.concurrent('simple entries', () => {
        it.concurrent('formats a basic msgid', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'Hello',
                    references: [{ file: 'src/app.ts', line: 5 }],
                },
            ]);
            expect(output).toContain('#: src/app.ts:5');
            expect(output).toContain('msgid "Hello"');
            expect(output).toContain('msgstr ""');
        });

        it.concurrent(
            'formats multiple references for same entry',
            ({ expect }) => {
                const output = generatePot([
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'Save',
                        references: [
                            { file: 'src/a.ts', line: 1 },
                            { file: 'src/b.ts', line: 10 },
                        ],
                    },
                ]);
                expect(output).toContain('#: src/a.ts:1');
                expect(output).toContain('#: src/b.ts:10');
            },
        );
    });

    describe.concurrent('plural entries', () => {
        it.concurrent('formats msgid_plural and msgstr[n]', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'One item',
                    msgidPlural: '%d items',
                    references: [{ file: 'src/app.ts', line: 10 }],
                },
            ]);
            expect(output).toContain('msgid "One item"');
            expect(output).toContain('msgid_plural "%d items"');
            expect(output).toContain('msgstr[0] ""');
            expect(output).toContain('msgstr[1] ""');
            expect(output).not.toMatch(/msgid "One item"\nmsgstr ""/);
        });
    });

    describe.concurrent('context entries', () => {
        it.concurrent('formats msgctxt', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgctxt: 'menu',
                    msgid: 'File',
                    references: [{ file: 'src/app.ts', line: 3 }],
                },
            ]);
            expect(output).toContain('msgctxt "menu"');
            expect(output).toContain('msgid "File"');
        });
    });

    describe.concurrent('escaping', () => {
        it.concurrent('escapes double quotes', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'Say "hello"',
                    references: [{ file: 'src/app.ts', line: 1 }],
                },
            ]);
            expect(output).toContain('msgid "Say \\"hello\\""');
        });

        it.concurrent('escapes backslashes', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'path\\to\\file',
                    references: [{ file: 'src/app.ts', line: 1 }],
                },
            ]);
            expect(output).toContain('msgid "path\\\\to\\\\file"');
        });

        it.concurrent('escapes tabs', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'col1\tcol2',
                    references: [{ file: 'src/app.ts', line: 1 }],
                },
            ]);
            expect(output).toContain('msgid "col1\\tcol2"');
        });

        it.concurrent('escapes newlines', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'line1\nline2',
                    references: [{ file: 'src/app.ts', line: 1 }],
                },
            ]);
            expect(output).toContain('\\n');
        });
    });

    describe.concurrent('annotations', () => {
        it.concurrent('emits #. for translator comment', ({ expect }) => {
            const output = generatePot([
                {
                    comment: 'Greeting shown on homepage',
                    domain: DEFAULT_DOMAIN,
                    msgid: 'Hello',
                    references: [{ file: 'src/app.ts', line: 5 }],
                },
            ]);
            expect(output).toContain('#. Greeting shown on homepage');
        });

        it.concurrent('emits #, for flags', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    flags: ['c-format'],
                    msgid: 'Hello %s',
                    references: [{ file: 'src/app.ts', line: 5 }],
                },
            ]);
            expect(output).toContain('#, c-format');
        });

        it.concurrent('emits multiple flags comma-separated', ({ expect }) => {
            const output = generatePot([
                {
                    domain: DEFAULT_DOMAIN,
                    flags: ['c-format', 'no-wrap'],
                    msgid: 'Hello %s',
                    references: [{ file: 'src/app.ts', line: 5 }],
                },
            ]);
            expect(output).toContain('#, c-format, no-wrap');
        });

        it.concurrent(
            'emits comment and flags in correct order',
            ({ expect }) => {
                const output = generatePot([
                    {
                        comment: '%s is the user name',
                        domain: DEFAULT_DOMAIN,
                        flags: ['c-format'],
                        msgid: 'Hello %s',
                        references: [{ file: 'src/app.ts', line: 5 }],
                    },
                ]);
                const commentIdx = output.indexOf('#. %s is the user name');
                const flagsIdx = output.indexOf('#, c-format');
                const refIdx = output.indexOf('#: src/app.ts:5');
                expect(commentIdx).toBeLessThan(flagsIdx);
                expect(flagsIdx).toBeLessThan(refIdx);
            },
        );
    });

    describe.concurrent('sorting', () => {
        it.concurrent(
            'sorts entries by file then line number',
            ({ expect }) => {
                const output = generatePot([
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'B',
                        references: [{ file: 'src/b.ts', line: 1 }],
                    },
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'A',
                        references: [{ file: 'src/a.ts', line: 1 }],
                    },
                ]);
                const aIdx = output.indexOf('msgid "A"');
                const bIdx = output.indexOf('msgid "B"');
                expect(aIdx).toBeLessThan(bIdx);
            },
        );
    });

    describe.concurrent('generatePotByDomain', () => {
        it.concurrent(
            'groups entries into separate pot strings by domain',
            ({ expect }) => {
                const result = generatePotByDomain([
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'Hello',
                        references: [{ file: 'src/app.ts', line: 1 }],
                    },
                    {
                        domain: 'admin',
                        msgid: 'Dashboard',
                        references: [{ file: 'src/admin.ts', line: 1 }],
                    },
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'Goodbye',
                        references: [{ file: 'src/app.ts', line: 2 }],
                    },
                ]);

                expect(result.size).toBe(2);
                expect(result.has(DEFAULT_DOMAIN)).toBe(true);
                expect(result.has('admin')).toBe(true);

                const defaultPot = result.get(DEFAULT_DOMAIN)!;
                expect(defaultPot).toContain('msgid "Hello"');
                expect(defaultPot).toContain('msgid "Goodbye"');
                expect(defaultPot).not.toContain('msgid "Dashboard"');

                const adminPot = result.get('admin')!;
                expect(adminPot).toContain('msgid "Dashboard"');
                expect(adminPot).not.toContain('msgid "Hello"');
            },
        );

        it.concurrent(
            'returns a single domain when all entries share it',
            ({ expect }) => {
                const result = generatePotByDomain([
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'A',
                        references: [{ file: 'src/a.ts', line: 1 }],
                    },
                    {
                        domain: DEFAULT_DOMAIN,
                        msgid: 'B',
                        references: [{ file: 'src/b.ts', line: 1 }],
                    },
                ]);

                expect(result.size).toBe(1);
                expect(result.has(DEFAULT_DOMAIN)).toBe(true);
            },
        );

        it.concurrent('returns empty map for no entries', ({ expect }) => {
            const result = generatePotByDomain([]);
            expect(result.size).toBe(0);
        });

        it.concurrent('each domain pot has its own header', ({ expect }) => {
            const result = generatePotByDomain([
                {
                    domain: DEFAULT_DOMAIN,
                    msgid: 'Hello',
                    references: [{ file: 'src/app.ts', line: 1 }],
                },
                {
                    domain: 'admin',
                    msgid: 'Dashboard',
                    references: [{ file: 'src/admin.ts', line: 1 }],
                },
            ]);

            for (const pot of result.values()) {
                expect(pot).toContain(
                    'Content-Type: text/plain; charset=UTF-8',
                );
                expect(pot).toContain('msgid ""');
            }
        });
    });
});
