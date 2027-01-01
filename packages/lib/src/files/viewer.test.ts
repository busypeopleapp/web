import {
    csvParts,
    isSVG,
    readText,
    textLanguage,
    viewerKind,
} from '@busypeople/lib/files/viewer';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/files/viewer', () => {
    it.concurrent('tells how a file shows', ({ expect }) => {
        for (const [type, name, kind] of [
            ['application/pdf', 'a', 'pdf'],
            ['Application/PDF; version=1.7', 'a.pdf', 'pdf'],
            ['application/octet-stream', 'a.PDF', 'pdf'],
            ['text/plain; charset=utf-8', 'a', 'text'],
            ['text/html', 'a.html', 'text'],
            ['application/json', 'a', 'text'],
            ['application/ld+json', 'a', 'text'],
            ['application/atom+xml', 'a', 'text'],
            ['', 'main.go', 'text'],
            ['application/octet-stream', 'server.log', 'text'],
            // What Windows says of a CSV, and browsers of TypeScript.
            ['application/vnd.ms-excel', 'a.csv', 'text'],
            ['video/mp2t', 'index.ts', 'text'],
            ['video/mp2t', 'film.m2ts', 'video'],
            ['video/mp4', 'a.mp4', 'video'],
            ['audio/mpeg', 'a.mp3', 'audio'],
            ['image/svg+xml', 'a.svg', 'image'],
            ['', 'a.ico', 'image'],
            ['image/heic', 'a.heic', null],
            ['image/tiff', 'a.txt', null],
            ['text/rtf', 'a.rtf', null],
            ['application/vnd.ms-excel', 'a.xls', null],
            ['application/zip', 'a.zip', null],
            ['application/octet-stream', 'a', null],
            ['', 'constructor', null],
            ['', 'a.constructor', null],
        ] as const) {
            expect(viewerKind(type, name), `${type} ${name}`).toBe(kind);
        }
    });

    it.concurrent('knows an SVG', ({ expect }) => {
        expect(isSVG('image/svg+xml; charset=utf-8', 'a')).toBe(true);
        expect(isSVG('', 'a.svg')).toBe(true);
        expect(isSVG('image/png', 'a.svg')).toBe(false);
    });

    it.concurrent('tells the language of a text', ({ expect }) => {
        expect(textLanguage('text/plain', 'a.md')).toBe('markdown');
        expect(textLanguage('text/plain', 'a.txt')).toBeNull();
        expect(textLanguage('text/csv; header=present', 'a')).toBe('csv');
        expect(textLanguage('application/ld+json', 'a')).toBe('json');
        expect(textLanguage('application/atom+xml', 'a')).toBe('xml');
        expect(textLanguage('text/plain', 'a')).toBeNull();
    });

    it.concurrent('reads a text as UTF-8', async ({ expect }) => {
        expect(await readText(new Blob(['\uFEFFété\r\n<b>']))).toEqual({
            cut: false,
            text: 'été\r\n<b>',
        });
        // Cut in the middle of the second é: left out.
        expect(await readText(new Blob(['été']), 4)).toEqual({
            cut: true,
            text: 'ét',
        });
        expect(await readText(new Blob(['été']), 5)).toEqual({
            cut: false,
            text: 'été',
        });
        expect(await readText(new Blob([]))).toEqual({ cut: false, text: '' });
        expect(
            await readText(new Blob([new Uint8Array([80, 75, 0, 1])])),
        ).toBeNull();
    });

    it.concurrent('tells the columns of a CSV', ({ expect }) => {
        const columns = (text: string) =>
            csvParts(text).flatMap(({ column, text: t }) =>
                column === null ? [] : [`${column}:${t}`],
            );
        expect(columns('a,b\n1,,3')).toEqual(['0:a', '1:b', '0:1', '2:3']);
        expect(columns('a;b,c;d')).toEqual(['0:a', '1:b,c', '2:d']);
        expect(columns('a\tb')).toEqual(['0:a', '1:b']);
        expect(columns('a,b,c\n"x, ""y""\nz",5" pipe,"",7')).toEqual([
            '0:a',
            '1:b',
            '2:c',
            '0:"x, ""y""\nz"',
            '1:5" pipe',
            '2:""',
            '3:7',
        ]);
        for (const text of ['', 'a,"b', 'a,b\r\n', '\n\n,,']) {
            expect(
                csvParts(text)
                    .map((p) => p.text)
                    .join(''),
            ).toBe(text);
        }
    });
});
