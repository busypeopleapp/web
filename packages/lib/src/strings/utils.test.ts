import {
    capitalize,
    countLines,
    limitText,
    normalizeNewLines,
    random,
    title,
} from '@busypeople/lib/strings/utils';

import { describe, it } from 'vitest';

describe.concurrent('utils/lib/strings', () => {
    describe.concurrent('title()', () => {
        it.concurrent('returns a titlilzed string', ({ expect }) => {
            expect(title('coucou')).to.be.equal('Coucou');
            expect(title('coucou\tle MONDE')).to.be.equal('Coucou\tLe MONDE');
            expect(title('\n\ncoucou\tle monde ?  ')).to.be.equal(
                '\n\nCoucou\tLe Monde ?  ',
            );
            expect(title('你好世界')).to.be.equal('你好世界');
            expect(title('épuisé')).to.be.equal('Épuisé');
        });
    });

    describe.concurrent('capitalize()', () => {
        it.concurrent('capitalizes the first letter', ({ expect }) => {
            expect(capitalize('hello')).to.be.equal('Hello');
            expect(capitalize('Hello')).to.be.equal('Hello');
            expect(capitalize('épuisé')).to.be.equal('Épuisé');
        });
        it.concurrent('handles empty string', ({ expect }) => {
            expect(capitalize('')).to.be.equal('');
        });
        it.concurrent('handles single character', ({ expect }) => {
            expect(capitalize('a')).to.be.equal('A');
        });
    });

    describe.concurrent('normalizeNewLines()', () => {
        it.concurrent('returns normalized new lines', ({ expect }) => {
            expect(
                normalizeNewLines('coucou\r\nle\rmonde\vça\n\nva ?'),
            ).to.be.equal('coucou\nle\rmonde\nça\n\nva ?');
        });
    });

    describe.concurrent('limitText()', () => {
        it.concurrent('does not limit text under threshold', ({ expect }) => {
            expect(limitText('abc', 3)).to.be.equal('abc');
        });
        it.concurrent('limits text above threshold', ({ expect }) => {
            expect(limitText('abc', 2)).to.be.equal('a…');
        });
    });

    describe.concurrent('random()', () => {
        it.concurrent('generates random string', ({ expect }) => {
            const items = Array.from({ length: 1000 }).map(() => random());

            items.forEach((str, i) => {
                expect(
                    items.indexOf(str),
                    `string ${str} found twice`,
                ).to.be.equal(i);
            });
        });
    });

    describe.concurrent('countLines()', () => {
        it.concurrent('well ... count lines', ({ expect }) => {
            expect(countLines('hello\nworld\n\r\nfo\ro\nbar')).to.be.equal(5);
        });
    });
});
