import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { beforeEach, describe, it, vi } from 'vitest';

import {
    createLocale,
    createLocaleModule,
    createPoFiles,
    ensureMsginit,
    parseLocaleCode,
} from '@busypeople/locales/cmd/create';

vi.mock('node:child_process', () => ({
    execSync: vi.fn(),
}));

vi.mock('node:fs', () => ({
    existsSync: vi.fn(),
    mkdirSync: vi.fn(),
    readdirSync: vi.fn(),
    writeFileSync: vi.fn(),
}));

beforeEach(() => {
    vi.resetAllMocks();
});

describe('@busypeople/locales/cmd/create', () => {
    describe.concurrent('parseLocaleCode', () => {
        it.concurrent('parses valid locale code', ({ expect }) => {
            const result = parseLocaleCode('fr_FR');
            expect(result).toEqual({ country: 'FR', language: 'fr' });
        });

        it.concurrent('parses another valid code', ({ expect }) => {
            const result = parseLocaleCode('en_US');
            expect(result).toEqual({ country: 'US', language: 'en' });
        });

        it.concurrent('throws on missing separator', ({ expect }) => {
            expect(() => parseLocaleCode('frFR')).toThrow(
                'Invalid locale code "frFR"',
            );
        });

        it.concurrent('throws on wrong part lengths', ({ expect }) => {
            expect(() => parseLocaleCode('fra_FR')).toThrow(
                'Expected format: ll_CC',
            );
        });

        it.concurrent('throws on too many parts', ({ expect }) => {
            expect(() => parseLocaleCode('fr_FR_extra')).toThrow(
                'Invalid locale code',
            );
        });

        it.concurrent('throws on empty string', ({ expect }) => {
            expect(() => parseLocaleCode('')).toThrow('Invalid locale code');
        });

        it.concurrent('throws on single part', ({ expect }) => {
            expect(() => parseLocaleCode('fr')).toThrow('Invalid locale code');
        });
    });

    describe('ensureMsginit', () => {
        it('succeeds when msginit is available', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));
            expect(() => ensureMsginit()).not.toThrow();
            expect(execSync).toHaveBeenCalledWith('msginit --version', {
                stdio: 'ignore',
            });
        });

        it('throws when msginit is not available', ({ expect }) => {
            vi.mocked(execSync).mockImplementation(() => {
                throw new Error('command not found');
            });
            expect(() => ensureMsginit()).toThrow('msginit is not available');
        });
    });

    describe('createLocaleModule', () => {
        it('writes module file', ({ expect }) => {
            createLocaleModule('fr_FR', 'fr', 'FR', '/tmp/src');

            expect(writeFileSync).toHaveBeenCalledWith(
                '/tmp/src/fr_FR.ts',
                expect.stringContaining("code: 'fr_FR'"),
                'utf-8',
            );
        });

        it('includes correct locale fields', ({ expect }) => {
            createLocaleModule('es_MX', 'es', 'MX', '/tmp/src');

            const content = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(content).toContain("country: 'MX'");
            expect(content).toContain("language: 'es'");
            expect(content).toContain("code: 'es_MX'");
            expect(content).toContain("localizedName: 'es_MX'");
            expect(content).toContain("name: 'es_MX'");
        });

        it('imports the compiled messages', ({ expect }) => {
            createLocaleModule('es_MX', 'es', 'MX', '/tmp/src');

            const content = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(content).toContain(
                "import messages from '@busypeople/locales/generated/es_MX'",
            );
            expect(content).toContain('    messages,\n');
        });

        it('uses @busypeople/locales/ paths for imports', ({ expect }) => {
            createLocaleModule('fr_FR', 'fr', 'FR', '/tmp/src');

            const content = vi.mocked(writeFileSync).mock.calls[0][1] as string;
            expect(content).toContain(
                "import defaultValue from '@busypeople/locales/en_US'",
            );
            expect(content).toContain(
                "import type { ILocale } from '@busypeople/locales/types/locale'",
            );
            expect(content).toContain('...defaultValue');
        });
    });

    describe('createPoFiles', () => {
        it('runs msginit for each pot file', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue([
                'messages.pot',
                'errors.pot',
            ] as unknown as ReturnType<typeof readdirSync>);

            createPoFiles('fr_FR', '/tmp/locales/fr_FR', '/tmp/locales');

            expect(execSync).toHaveBeenCalledTimes(2);
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('messages.pot'),
                { stdio: 'inherit' },
            );
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('errors.pot'),
                { stdio: 'inherit' },
            );
        });

        it('generates correct output paths', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue([
                'default.pot',
            ] as unknown as ReturnType<typeof readdirSync>);

            createPoFiles('fr_FR', '/tmp/locales/fr_FR', '/tmp/locales');

            const cmd = vi.mocked(execSync).mock.calls[0][0] as string;
            expect(cmd).toContain('--input="/tmp/locales/default.pot"');
            expect(cmd).toContain(
                '--output-file="/tmp/locales/fr_FR/default.po"',
            );
            expect(cmd).toContain('--locale="fr_FR.UTF-8"');
            expect(cmd).toContain('--no-translator');
        });

        it('warns when no pot files found', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue(
                [] as unknown as ReturnType<typeof readdirSync>,
            );
            const stderrSpy = vi
                .spyOn(process.stderr, 'write')
                .mockReturnValue(true);

            createPoFiles('fr_FR', '/tmp/locales/fr_FR', '/tmp/locales');

            expect(execSync).not.toHaveBeenCalled();
            expect(stderrSpy).toHaveBeenCalledWith(
                expect.stringContaining('no .pot files found'),
            );
            stderrSpy.mockRestore();
        });

        it('ignores non-pot files', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue([
                'readme.md',
                'messages.pot',
                'data.json',
            ] as unknown as ReturnType<typeof readdirSync>);

            createPoFiles('fr_FR', '/tmp/locales/fr_FR', '/tmp/locales');

            expect(execSync).toHaveBeenCalledTimes(1);
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('messages.pot'),
                expect.anything(),
            );
        });
    });

    describe('createLocale', () => {
        it('throws on invalid locale code', ({ expect }) => {
            expect(() =>
                createLocale('invalid', '/tmp/locales', '/tmp/src'),
            ).toThrow('Invalid locale code');
        });

        it('throws when locale directory already exists', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));
            vi.mocked(existsSync).mockReturnValue(true);

            expect(() =>
                createLocale('fr_FR', '/tmp/locales', '/tmp/src'),
            ).toThrow('Locale directory already exists');
        });

        it('throws when module file already exists', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));
            vi.mocked(existsSync)
                .mockReturnValueOnce(false) // localePoDir check
                .mockReturnValueOnce(true); // modulePath check
            vi.mocked(readdirSync).mockReturnValue(
                [] as unknown as ReturnType<typeof readdirSync>,
            );

            expect(() =>
                createLocale('fr_FR', '/tmp/locales', '/tmp/src'),
            ).toThrow('Locale module already exists');
        });

        it('creates locale successfully', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));
            vi.mocked(existsSync).mockReturnValue(false);
            vi.mocked(readdirSync).mockReturnValue([
                'default.pot',
            ] as unknown as ReturnType<typeof readdirSync>);
            const stderrSpy = vi
                .spyOn(process.stderr, 'write')
                .mockReturnValue(true);

            createLocale('fr_FR', '/tmp/locales', '/tmp/src');

            expect(mkdirSync).toHaveBeenCalledWith('/tmp/locales/fr_FR');
            expect(writeFileSync).toHaveBeenCalledWith(
                '/tmp/src/fr_FR.ts',
                expect.stringContaining("code: 'fr_FR'"),
                'utf-8',
            );
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('msginit'),
                { stdio: 'inherit' },
            );
            expect(stderrSpy).toHaveBeenCalledWith(
                expect.stringContaining('Created locale fr_FR'),
            );

            stderrSpy.mockRestore();
        });
    });
});
