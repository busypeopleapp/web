import { execSync } from 'node:child_process';
import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { beforeEach, describe, it, vi } from 'vitest';

import {
    ensureMsgmerge,
    ensureMsginit,
    getLocales,
    SOURCE_LOCALE,
    updateLocales,
    updatePoFiles,
} from '@busypeople/locales/cmd/update';

vi.mock('node:child_process', () => ({
    execSync: vi.fn(),
}));

vi.mock('node:fs', () => ({
    readdirSync: vi.fn(),
    statSync: vi.fn(),
    unlinkSync: vi.fn(),
}));

beforeEach(() => {
    vi.resetAllMocks();
});

describe('@busypeople/locales/cmd/update', () => {
    describe('ensureMsgmerge', () => {
        it('succeeds when msgmerge is available', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));
            expect(() => ensureMsgmerge()).not.toThrow();
            expect(execSync).toHaveBeenCalledWith('msgmerge --version', {
                stdio: 'ignore',
            });
        });

        it('throws when msgmerge is not available', ({ expect }) => {
            vi.mocked(execSync).mockImplementation(() => {
                throw new Error('command not found');
            });
            expect(() => ensureMsgmerge()).toThrow('msgmerge is not available');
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

    describe('getLocales', () => {
        it('returns only directories sorted alphabetically', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue([
                'fr_FR',
                'default.pot',
                'es_MX',
                'app.pot',
            ] as unknown as ReturnType<typeof readdirSync>);
            vi.mocked(statSync).mockImplementation((p) => {
                const name = String(p).split('/').pop();
                return {
                    isDirectory: () => name === 'fr_FR' || name === 'es_MX',
                } as ReturnType<typeof statSync>;
            });

            const result = getLocales('/tmp/locales');
            expect(result).toEqual(['es_MX', 'fr_FR']);
        });

        it('returns empty array when no directories', ({ expect }) => {
            vi.mocked(readdirSync).mockReturnValue([
                'default.pot',
            ] as unknown as ReturnType<typeof readdirSync>);
            vi.mocked(statSync).mockReturnValue({
                isDirectory: () => false,
            } as ReturnType<typeof statSync>);

            const result = getLocales('/tmp/locales');
            expect(result).toEqual([]);
        });
    });

    describe('updatePoFiles', () => {
        it('merges existing po files with matching pot', ({ expect }) => {
            // First readdirSync: pot files in localesDir
            // Second readdirSync: po files in locale dir
            vi.mocked(readdirSync)
                .mockReturnValueOnce([
                    'app.pot',
                    'default.pot',
                ] as unknown as ReturnType<typeof readdirSync>)
                .mockReturnValueOnce([
                    'app.po',
                    'default.po',
                ] as unknown as ReturnType<typeof readdirSync>);

            const result = updatePoFiles('fr_FR', '/tmp/locales');

            // A merge, then the fuzzy entries emptied, per catalog.
            expect(execSync).toHaveBeenCalledTimes(4);
            expect(execSync).toHaveBeenCalledWith(
                'msgattrib --clear-fuzzy --empty --output-file="/tmp/locales/fr_FR/app.po" "/tmp/locales/fr_FR/app.po"',
                { stdio: 'inherit' },
            );
            expect(execSync).toHaveBeenCalledWith(
                'msgmerge --update --backup=none --no-fuzzy-matching "/tmp/locales/fr_FR/app.po" "/tmp/locales/app.pot"',
                { stdio: 'inherit' },
            );
            expect(execSync).toHaveBeenCalledWith(
                'msgmerge --update --backup=none --no-fuzzy-matching "/tmp/locales/fr_FR/default.po" "/tmp/locales/default.pot"',
                { stdio: 'inherit' },
            );
            expect(result).toEqual({ created: 0, merged: 2, removed: 0 });
        });

        it('creates po files for new pot templates', ({ expect }) => {
            vi.mocked(readdirSync)
                .mockReturnValueOnce([
                    'app.pot',
                    'default.pot',
                ] as unknown as ReturnType<typeof readdirSync>)
                .mockReturnValueOnce(
                    [] as unknown as ReturnType<typeof readdirSync>,
                );

            const result = updatePoFiles('fr_FR', '/tmp/locales');

            // A creation, then the fuzzy entries emptied, per catalog.
            expect(execSync).toHaveBeenCalledTimes(4);
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('msginit'),
                { stdio: 'inherit' },
            );
            expect(execSync).toHaveBeenCalledWith(
                'msginit --input="/tmp/locales/app.pot" --output-file="/tmp/locales/fr_FR/app.po" --locale="fr_FR.UTF-8" --no-translator',
                { stdio: 'inherit' },
            );
            expect(result).toEqual({ created: 2, merged: 0, removed: 0 });
        });

        it('empties the source locale catalogs', ({ expect }) => {
            vi.mocked(readdirSync)
                .mockReturnValueOnce(['default.pot'] as unknown as ReturnType<
                    typeof readdirSync
                >)
                .mockReturnValueOnce(['default.po'] as unknown as ReturnType<
                    typeof readdirSync
                >);

            updatePoFiles(SOURCE_LOCALE, '/tmp/locales');

            // Its messages are the source texts: no translation kept.
            expect(execSync).toHaveBeenCalledWith(
                'msgfilter --keep-header --input="/tmp/locales/en_US/default.po" --output-file="/tmp/locales/en_US/default.po" true',
                { stdio: 'inherit' },
            );
        });

        it('removes po files without matching pot', ({ expect }) => {
            vi.mocked(readdirSync)
                .mockReturnValueOnce(
                    [] as unknown as ReturnType<typeof readdirSync>,
                )
                .mockReturnValueOnce(['orphan.po'] as unknown as ReturnType<
                    typeof readdirSync
                >);

            const result = updatePoFiles('fr_FR', '/tmp/locales');

            expect(unlinkSync).toHaveBeenCalledWith(
                '/tmp/locales/fr_FR/orphan.po',
            );
            expect(execSync).not.toHaveBeenCalled();
            expect(result).toEqual({ created: 0, merged: 0, removed: 1 });
        });

        it('handles mix of merge, create, and remove', ({ expect }) => {
            vi.mocked(readdirSync)
                .mockReturnValueOnce([
                    'default.pot',
                    'shop.pot',
                ] as unknown as ReturnType<typeof readdirSync>)
                .mockReturnValueOnce([
                    'default.po',
                    'orphan.po',
                ] as unknown as ReturnType<typeof readdirSync>);

            const result = updatePoFiles('fr_FR', '/tmp/locales');

            // default.po merged with default.pot
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('msgmerge'),
                { stdio: 'inherit' },
            );
            // shop.po created from shop.pot
            expect(execSync).toHaveBeenCalledWith(
                expect.stringContaining('msginit'),
                { stdio: 'inherit' },
            );
            // orphan.po removed
            expect(unlinkSync).toHaveBeenCalledWith(
                '/tmp/locales/fr_FR/orphan.po',
            );
            expect(result).toEqual({ created: 1, merged: 1, removed: 1 });
        });

        it('ignores non-pot and non-po files', ({ expect }) => {
            vi.mocked(readdirSync)
                .mockReturnValueOnce([
                    'readme.md',
                    'default.pot',
                ] as unknown as ReturnType<typeof readdirSync>)
                .mockReturnValueOnce([
                    'data.json',
                    'default.po',
                ] as unknown as ReturnType<typeof readdirSync>);

            const result = updatePoFiles('fr_FR', '/tmp/locales');

            // The merge and its cleaning.
            expect(execSync).toHaveBeenCalledTimes(2);
            expect(unlinkSync).not.toHaveBeenCalled();
            expect(result).toEqual({ created: 0, merged: 1, removed: 0 });
        });
    });

    describe('updateLocales', () => {
        it('updates all locale directories', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));

            // getLocales: readdirSync on localesDir
            // then updatePoFiles calls readdirSync twice per locale
            vi.mocked(readdirSync).mockImplementation((p) => {
                const dir = String(p);
                if (dir === '/tmp/locales') {
                    return ['fr_FR', 'default.pot'] as unknown as ReturnType<
                        typeof readdirSync
                    >;
                }
                if (dir === '/tmp/locales/fr_FR') {
                    return ['default.po'] as unknown as ReturnType<
                        typeof readdirSync
                    >;
                }
                return [] as unknown as ReturnType<typeof readdirSync>;
            });
            vi.mocked(statSync).mockImplementation((p) => {
                const name = String(p).split('/').pop();
                return {
                    isDirectory: () => name === 'fr_FR',
                } as ReturnType<typeof statSync>;
            });

            const stderrSpy = vi
                .spyOn(process.stderr, 'write')
                .mockReturnValue(true);

            updateLocales('/tmp/locales');

            // ensureMsgmerge + ensureMsginit + 1 msgmerge call + its cleaning
            expect(execSync).toHaveBeenCalledTimes(4);
            expect(stderrSpy).toHaveBeenCalledWith(
                'Updated 1 locale(s): 1 merged, 0 created, 0 removed.\n',
            );
            stderrSpy.mockRestore();
        });

        it('warns when no locale directories found', ({ expect }) => {
            vi.mocked(execSync).mockReturnValue(Buffer.from(''));
            vi.mocked(readdirSync).mockReturnValue([
                'default.pot',
            ] as unknown as ReturnType<typeof readdirSync>);
            vi.mocked(statSync).mockReturnValue({
                isDirectory: () => false,
            } as ReturnType<typeof statSync>);

            const stderrSpy = vi
                .spyOn(process.stderr, 'write')
                .mockReturnValue(true);

            updateLocales('/tmp/locales');

            expect(stderrSpy).toHaveBeenCalledWith(
                'No locale directories found. Run create-locale first.\n',
            );
            stderrSpy.mockRestore();
        });

        it('throws when msgmerge is not available', ({ expect }) => {
            vi.mocked(execSync).mockImplementation(() => {
                throw new Error('command not found');
            });

            expect(() => updateLocales('/tmp/locales')).toThrow(
                'msgmerge is not available',
            );
        });
    });
});
