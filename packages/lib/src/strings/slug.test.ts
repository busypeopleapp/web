import { slugify } from '@busypeople/lib/strings/slug';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/strings/slug', () => {
    describe.concurrent('slugify()', () => {
        it.concurrent('returns a valid slug', ({ expect }) => {
            expect(slugify('coucou')).to.be.equal('coucou');
            expect(slugify('coucou\tle monde')).to.be.equal('coucou-le-monde');
            expect(slugify('\n\ncoucou\tle monde ?  ')).to.be.equal(
                'coucou-le-monde',
            );
            expect(slugify('你好世界')).to.be.equal('ni-hao-shi-jie');
            expect(slugify('épuisÉé')).to.be.equal('epuisee');
        });
    });
});
