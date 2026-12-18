import {
    isPageGuestActive,
    pageGuestRefusal,
} from '@busypeople/lib/guests/page-guests';

import axios from 'axios';
import { describe, expect, it } from 'vitest';

/** A refusal as the API client throws it. */
const refusal = (status: number, type: string) =>
    Object.assign(new axios.AxiosError(type), {
        response: { data: { message: 'why', type }, status },
    });

describe('@busypeople/lib/guests/page-guests', () => {
    it('tells the invitations still opening the page', () => {
        const active = (
            ['pending', 'accepted', 'expired', 'revoked'] as const
        ).map((state) => isPageGuestActive({ state }));
        expect(active).toEqual([true, true, false, false]);
    });

    it('tells why invitations are refused', () => {
        for (const [status, type] of [
            [403, 'GuestAccessDisabled'],
            [429, 'GuestLimitMember'],
            [429, 'GuestLimitWorkspace'],
            [501, 'NoMailing'],
        ] as const) {
            expect(pageGuestRefusal(refusal(status, type))).toEqual({
                message: 'why',
                type,
            });
        }
        // About what was typed: left to the form.
        expect(pageGuestRefusal(refusal(422, 'InvalidRequest'))).toBeNull();
        expect(pageGuestRefusal(new Error('down'))).toBeNull();
    });
});
