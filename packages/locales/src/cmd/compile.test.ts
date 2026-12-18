import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, describe, it, vi } from 'vitest';

import {
    HEADER,
    compileAll,
    compileLocale,
    generateList,
    parsePo,
} from '@busypeople/locales/cmd/compile';

vi.mock('node:fs', () => ({
    mkdirSync: vi.fn(),
    readdirSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
}));

beforeEach(() => {
    vi.resetAllMocks();
});

describe('@busypeople/locales/cmd/compile', () => {
    describe.concurrent('parsePo', () => {
        it.concurrent('joins wrapped strings', ({ expect }) => {
            const entries = parsePo(`
#: src/a.tsx:1
msgid ""
"Group tasks into milestones. Turning this off hides milestones without "
"deleting them."
msgstr ""
"Regrouper les tâches en jalons. Désactiver cette option masque les jalons "
"sans les supprimer."

msgid "%d item"
msgid_plural ""
"%d items, "
"wrapped"
msgstr[0] "%d élément"
msgstr[1] ""
"%d éléments, "
"coupé"
`);
            expect(entries).toEqual([
                {
                    msgid: 'Group tasks into milestones. Turning this off hides milestones without deleting them.',
                    translations: [
                        'Regrouper les tâches en jalons. Désactiver cette option masque les jalons sans les supprimer.',
                    ],
                },
                {
                    msgid: '%d item',
                    msgidPlural: '%d items, wrapped',
                    translations: ['%d élément', '%d éléments, coupé'],
                },
            ]);
        });

        it.concurrent('parses simple msgid/msgstr', ({ expect }) => {
            const entries = parsePo(`
msgid "Hello"
msgstr "Bonjour"
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
            expect(entries[0].translations).toEqual(['Bonjour']);
        });

        it.concurrent('parses entry with context', ({ expect }) => {
            const entries = parsePo(`
msgctxt "greeting"
msgid "Hello"
msgstr "Salut"
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].context).toBe('greeting');
            expect(entries[0].msgid).toBe('Hello');
            expect(entries[0].translations).toEqual(['Salut']);
        });

        it.concurrent('parses plural forms', ({ expect }) => {
            const entries = parsePo(`
msgid "%d item"
msgid_plural "%d items"
msgstr[0] "%d article"
msgstr[1] "%d articles"
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('%d item');
            expect(entries[0].msgidPlural).toBe('%d items');
            expect(entries[0].translations).toEqual([
                '%d article',
                '%d articles',
            ]);
        });

        it.concurrent('skips header entry', ({ expect }) => {
            const entries = parsePo(`
msgid ""
msgstr ""
"Content-Type: text/plain; charset=UTF-8\\n"
"Language: fr\\n"

msgid "Hello"
msgstr "Bonjour"
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
        });

        it.concurrent('parses multiple entries', ({ expect }) => {
            const entries = parsePo(`
msgid "Hello"
msgstr "Bonjour"

msgid "Goodbye"
msgstr "Au revoir"
`);
            expect(entries).toHaveLength(2);
            expect(entries[0].msgid).toBe('Hello');
            expect(entries[1].msgid).toBe('Goodbye');
        });

        it.concurrent('skips comment lines', ({ expect }) => {
            const entries = parsePo(`
#: src/app.ts:42
#, fuzzy
msgid "Hello"
msgstr "Bonjour"
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
            // A fuzzy entry is a guess: left untranslated.
            expect(entries[0].translations).toEqual([]);
        });

        it.concurrent('keeps translations that are not fuzzy', ({ expect }) => {
            const entries = parsePo(`
#: src/app.ts:42
msgid "Hello"
msgstr "Bonjour"
`);
            expect(entries[0].translations).toEqual(['Bonjour']);
        });

        it.concurrent('handles escaped characters', ({ expect }) => {
            const entries = parsePo(`
msgid "Say \\"hello\\""
msgstr "Dire \\"bonjour\\""
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Say "hello"');
            expect(entries[0].translations).toEqual(['Dire "bonjour"']);
        });

        it.concurrent('handles empty translations', ({ expect }) => {
            const entries = parsePo(`
msgid "Hello"
msgstr ""
`);
            expect(entries).toHaveLength(1);
            expect(entries[0].translations).toEqual(['']);
        });

        it.concurrent(
            'omits context and msgidPlural when absent',
            ({ expect }) => {
                const entries = parsePo(`
msgid "Hello"
msgstr "Bonjour"
`);
                expect(entries[0]).not.toHaveProperty('context');
                expect(entries[0]).not.toHaveProperty('msgidPlural');
            },
        );
    });

    describe('compileLocale', () => {
        const mockPo = (files: Record<string, string>) => {
            vi.mocked(readdirSync).mockReturnValue(
                Object.keys(files) as unknown as ReturnType<typeof readdirSync>,
            );
            vi.mocked(readFileSync).mockImplementation((path) => {
                const name = String(path).split('/').pop() ?? '';
                return files[name] ?? '';
            });
        };

        it('writes the messages module', ({ expect }) => {
            mockPo({
                'default.po': `
msgid ""
msgstr ""
"Language: fr\\n"

msgid "Hello"
msgstr "Bonjour"
`,
            });

            const count = compileLocale('fr_FR', '/locales', '/out');

            expect(count).toBe(1);
            expect(writeFileSync).toHaveBeenCalledTimes(1);
            const [path, written] = vi.mocked(writeFileSync).mock.calls[0];
            expect(path).toBe('/out/fr_FR.ts');
            expect(String(written).startsWith(HEADER)).toBe(true);
            expect(written).toContain('/* eslint-disable */');
            expect(written).toContain('const messages: IMessage[] = [');
            expect(written).toContain('export default messages;');
            expect(written).toContain("message: 'Hello'");
            expect(written).toContain("translations: ['Bonjour']");
        });

        it('sets domain for non-default .po files', ({ expect }) => {
            mockPo({ 'app.po': 'msgid "Hello"\nmsgstr "Bonjour"\n' });

            compileLocale('fr_FR', '/locales', '/out');

            const written = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(written).toContain("domain: 'app'");
        });

        it('omits domain for default .po files', ({ expect }) => {
            mockPo({ 'default.po': 'msgid "Hello"\nmsgstr "Bonjour"\n' });

            compileLocale('fr_FR', '/locales', '/out');

            const written = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(written).not.toContain('domain:');
        });

        it('writes an empty list when there is nothing to translate', ({
            expect,
        }) => {
            mockPo({ 'default.po': 'msgid ""\nmsgstr ""\n' });

            expect(compileLocale('fr_FR', '/locales', '/out')).toBe(0);
            const written = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(written).toContain('const messages: IMessage[] = [];');
        });

        it('throws when no .po files found', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue(
                [] as unknown as ReturnType<typeof readdirSync>,
            );

            expect(() => compileLocale('fr_FR', '/locales', '/out')).toThrow(
                'No .po files found',
            );
        });

        it('merges multiple .po files sorted by name', ({ expect }) => {
            mockPo({
                'shop.po': 'msgid "Buy"\nmsgstr "Acheter"\n',
                'default.po': 'msgid "Hello"\nmsgstr "Bonjour"\n',
            });

            const count = compileLocale('fr_FR', '/locales', '/out');

            expect(count).toBe(2);
            const written = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            // default.po comes before shop.po alphabetically
            expect(written.indexOf("message: 'Hello'")).toBeLessThan(
                written.indexOf("message: 'Buy'"),
            );
        });
    });

    describe('compileAll', () => {
        it('compiles all locale directories', ({ expect }) => {
            // First call: list locale dirs; subsequent: list .po files
            vi.mocked(readdirSync)
                .mockReturnValueOnce([
                    { name: 'fr_FR', isDirectory: () => true },
                ] as unknown as ReturnType<typeof readdirSync>)
                .mockReturnValueOnce(['default.po'] as unknown as ReturnType<
                    typeof readdirSync
                >);
            vi.mocked(readFileSync).mockReturnValue(
                'msgid "Hello"\nmsgstr "Bonjour"\n',
            );

            const stderrSpy = vi
                .spyOn(process.stderr, 'write')
                .mockReturnValue(true);

            compileAll('/locales', '/out');

            expect(mkdirSync).toHaveBeenCalledWith('/out', { recursive: true });
            // messages module + list.ts
            expect(writeFileSync).toHaveBeenCalledTimes(2);
            expect(stderrSpy).toHaveBeenCalledWith(
                expect.stringContaining('Compiled fr_FR'),
            );
            const listCall = vi
                .mocked(writeFileSync)
                .mock.calls.find((c) => c[0] === '/out/list.ts');
            expect(listCall).toBeDefined();
            const listContent = listCall![1] as string;
            expect(listContent).toContain(
                "import fr_FR from '@busypeople/locales/fr_FR'",
            );
            expect(listContent).toContain('export default [fr_FR]');
            stderrSpy.mockRestore();
        });

        it('warns when no locale directories found', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue(
                [] as unknown as ReturnType<typeof readdirSync>,
            );

            const stderrSpy = vi
                .spyOn(process.stderr, 'write')
                .mockReturnValue(true);

            compileAll('/locales', '/out');

            expect(writeFileSync).not.toHaveBeenCalled();
            expect(stderrSpy).toHaveBeenCalledWith(
                'No locale directories found.\n',
            );
            stderrSpy.mockRestore();
        });
    });

    describe('generateList', () => {
        it('generates list.ts with imports and export', ({ expect }) => {
            generateList(['en_US', 'fr_FR'], '/out');

            expect(writeFileSync).toHaveBeenCalledWith(
                '/out/list.ts',
                expect.any(String),
                'utf-8',
            );
            const content = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(content.startsWith(HEADER)).toBe(true);
            expect(content).toContain(
                "import en_US from '@busypeople/locales/en_US'",
            );
            expect(content).toContain(
                "import fr_FR from '@busypeople/locales/fr_FR'",
            );
            expect(content).toContain('export default [en_US, fr_FR]');
        });
    });
});
