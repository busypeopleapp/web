import { applyMemberUpdate } from '@busypeople/lib/members/updates';

import { describe, expect, it } from 'vitest';

describe('workspace member updates', () => {
    const member = {
        email: 'ada@example.com',
        first_name: 'Ada',
        last_name: 'Lovelace',
        nickname: 'ada',
        position: 'Designer',
        title: 'Mme',
        user_id: 'u1',
    };

    it('takes the names and position of the update, the rest as is', () => {
        expect(
            applyMemberUpdate(member, {
                first_name: 'Augusta',
                last_name: 'King',
                nickname: 'ada',
                position: 'Head of design',
                title: 'Mme',
                user: 'u1',
            }),
        ).toEqual({
            email: 'ada@example.com',
            first_name: 'Augusta',
            last_name: 'King',
            middle_name: '',
            nickname: 'ada',
            picture: null,
            position: 'Head of design',
            title: 'Mme',
            user_id: 'u1',
        });
    });

    it('empties the names missing from the update, and a cleared position', () => {
        expect(
            applyMemberUpdate(member, {
                first_name: 'Ada',
                last_name: 'Lovelace',
                position: null,
                user: 'u1',
            }),
        ).toMatchObject({ nickname: '', position: null, title: '' });
    });

    it('takes the new picture, or none', () => {
        const picture = { color: '#336699', id: 'p2' };
        expect(
            applyMemberUpdate(member, { picture, position: null, user: 'u1' }),
        ).toMatchObject({ picture });
        expect(
            applyMemberUpdate(
                { ...member, picture },
                { position: null, user: 'u1' },
            ),
        ).toMatchObject({ picture: null });
    });
});
