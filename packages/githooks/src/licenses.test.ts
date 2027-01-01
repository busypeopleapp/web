import type { IPackageLicense } from '@busypeople/githooks/licenses';
import {
    disallowed,
    effectiveLicense,
    isAllowed,
    licenceList,
    LICENSE_TEXTS,
    listPackages,
    thirdPartyNotice,
    withoutText,
} from '@busypeople/githooks/licenses';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'vitest';

const pkg = (
    name: string,
    license: string,
    version = '1.0.0',
): IPackageLicense => ({
    license,
    name,
    paths: ['/nonexistent'],
    versions: [version],
});

describe('@busypeople/githooks/licenses', () => {
    describe.concurrent('isAllowed', () => {
        it.concurrent.for<[string, boolean]>([
            ['MIT', true],
            ['Apache-2.0', true],
            ['MPL-2.0', true],
            ['MIT/X11', true],
            ['(MIT OR GPL-3.0-or-later)', true],
            ['(MPL-2.0 OR Apache-2.0)', true],
            ['(MIT AND Zlib)', true],
            ['OFL-1.1', true],
            ['(MIT AND GPL-3.0-only)', false],
            ['GPL-3.0-only', false],
            ['AGPL-3.0-or-later', false],
            ['LGPL-2.1-or-later', false],
            ['BSD', false],
            ['Unknown', false],
            ['', false],
        ])('%s', ([license, allowed], { expect }) => {
            expect(isAllowed(license)).toBe(allowed);
        });
    });

    describe.concurrent('effectiveLicense', () => {
        it.concurrent(
            'applies a reviewed override for its version only',
            ({ expect }) => {
                expect(effectiveLicense(pkg('duck', 'BSD', '0.1.12'))).toBe(
                    'BSD-2-Clause',
                );
                expect(effectiveLicense(pkg('duck', 'BSD', '0.2.0'))).toBe(
                    'BSD',
                );
            },
        );
    });

    describe.concurrent('disallowed', () => {
        it.concurrent('lists the packages to review', ({ expect }) => {
            expect(
                disallowed([
                    pkg('ok', 'MIT'),
                    pkg('copyleft', 'GPL-2.0-only'),
                    pkg('nothing', ''),
                ]),
            ).toEqual([
                'copyleft@1.0.0: GPL-2.0-only',
                'nothing@1.0.0: unknown',
            ]);
        });
    });

    describe.concurrent('withoutText', () => {
        it.concurrent('lists the packages without a text', ({ expect }) => {
            expect(
                withoutText([pkg('jed', 'MIT'), pkg('unknown', 'MIT')]),
            ).toEqual(['unknown@1.0.0']);
        });

        it.concurrent('has every text it names', ({ expect }) => {
            for (const name of Object.keys(LICENSE_TEXTS)) {
                expect(
                    thirdPartyNotice(licenceList([pkg(name, 'MIT')])),
                ).toContain('Copyright');
            }
        });
    });

    describe.concurrent('thirdPartyNotice', () => {
        it.concurrent('has one section per package', ({ expect }) => {
            const notice = thirdPartyNotice(
                licenceList([pkg('a', 'MIT'), pkg('b', 'ISC')]),
            );
            expect(notice).toContain('## a 1.0.0\n\nLicense: MIT');
            expect(notice).toContain('## b 1.0.0\n\nLicense: ISC');
            expect(notice).toContain('ships no license file');
        });

        it.concurrent('adds the text a package lacks', ({ expect }) => {
            const notice = thirdPartyNotice(licenceList([pkg('jed', 'MIT')]));
            expect(notice).toContain('Copyright JS Foundation');
            expect(notice).toContain('Copyright (c) Alexandru Marasteanu');
            expect(notice).not.toContain('ships no license file');
        });

        it.concurrent('says which packages are modified', ({ expect }) => {
            expect(
                thirdPartyNotice(
                    licenceList([pkg('@mediapipe/tasks-vision', 'Apache-2.0')]),
                ),
            ).toContain('Modified by BusyPeople');
        });

        it.concurrent('has the license of the bundled data', ({ expect }) => {
            const notice = thirdPartyNotice(licenceList([]));
            expect(notice).toContain(
                '## SecLists (the most common passwords)\n\nLicense: MIT',
            );
            expect(notice).toContain('Copyright (c) 2018 Daniel Miessler');
        });
    });

    it('ships the licenses of what PDF.js includes, no GPL font', ({
        expect,
    }) => {
        const pdfjs = listPackages().filter((p) => p.name === 'pdfjs-dist');
        const [{ text }] = licenceList(pdfjs, []);
        expect(text).toContain('PDFium Authors');
        expect(text).toContain('Adobe');
        expect(text).not.toContain('LIBERATION');
        const shipped = readFileSync(
            join(import.meta.dirname, '../../ui/src/lib/pdf-files.ts'),
            'utf-8',
        );
        expect(shipped).not.toMatch(/import .*Liberation/);
    });
});
