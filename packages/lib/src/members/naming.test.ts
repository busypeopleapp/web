import { displayName } from '@busypeople/lib/members/names';
import {
    DEFAULT_MEMBER_NAMING,
    matchesShownNames,
    parseMemberNaming,
    refusedNameFields,
    shownNames,
    withoutUnusedNames,
} from '@busypeople/lib/members/naming';

import { describe, expect, it } from 'vitest';

const setting = (key: string, value: string) => ({ key, kind: 'bool', value });

describe('member naming', () => {
    it('reads the two settings, both on by default', () => {
        expect(parseMemberNaming([])).toEqual(DEFAULT_MEMBER_NAMING);
        expect(
            parseMemberNaming([
                setting('workspace.civility', 'false'),
                setting('workspace.nicknames', 'true'),
            ]),
        ).toEqual({ civility: false, nicknames: true });
    });

    const ada = {
        first_name: 'Ada',
        last_name: 'Lovelace',
        nickname: 'ada',
        title: 'Mme',
    };

    it('keeps a member as is when both are on', () => {
        expect(shownNames(ada, DEFAULT_MEMBER_NAMING)).toBe(ada);
    });

    it('leaves out what the workspace doesn’t use, from the name too', () => {
        const shown = shownNames(ada, { civility: false, nicknames: false });
        expect(shown).toMatchObject({
            first_name: 'Ada',
            last_name: 'Lovelace',
        });
        expect(shown.title).toBeUndefined();
        expect(shown.nickname).toBeUndefined();
        expect(displayName(shown)).toBe('Ada Lovelace');
        expect(
            displayName(shownNames(ada, { civility: true, nicknames: false })),
        ).toBe('Mme Ada Lovelace');
    });

    it('finds the civility or nickname refused in field errors', () => {
        expect(refusedNameFields(undefined)).toEqual([]);
        expect(
            refusedNameFields({
                first_name: ['too long'],
                nickname: ['not used in this workspace'],
            }),
        ).toEqual(['nickname']);
    });

    it('matches a search through the names the workspace shows only', () => {
        const off = { civility: true, nicknames: false };
        expect(matchesShownNames(ada, 'love', off)).toBe(true);
        expect(
            matchesShownNames({ ...ada, first_name: 'Jérôme' }, 'jero', off),
        ).toBe(true);
        // Found by the server through the nickname alone: left out.
        expect(
            matchesShownNames({ ...ada, nickname: 'zorro' }, 'zor', off),
        ).toBe(false);
        expect(
            matchesShownNames(
                { ...ada, nickname: 'zorro' },
                'zor',
                DEFAULT_MEMBER_NAMING,
            ),
        ).toBe(true);
    });

    it('leaves the unused civility and nickname out of a request', () => {
        expect(
            withoutUnusedNames(ada, { civility: false, nicknames: false }),
        ).toEqual({ first_name: 'Ada', last_name: 'Lovelace' });
        expect(withoutUnusedNames(ada, DEFAULT_MEMBER_NAMING)).toEqual(ada);
    });
});
