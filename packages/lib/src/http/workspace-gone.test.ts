import {
    hintsWorkspaceGone,
    sentSignedIn,
} from '@busypeople/lib/http/workspace-gone';

import { AxiosHeaders } from 'axios';
import { describe, it } from 'vitest';

const rejected = (
    status: number,
    type: string,
    workspace?: string,
    token: string | null = 'token',
) => {
    const headers = new AxiosHeaders();
    if (workspace) headers.set('X-BusyPeople-Workspace', workspace);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return {
        config: { headers },
        response: { data: { message: 'refused', type }, status },
    };
};

describe('hintsWorkspaceGone', () => {
    it.concurrent('spots a 404 in a workspace (deleted)', ({ expect }) => {
        expect(hintsWorkspaceGone(rejected(404, 'NotFound', 'w1'))).toBe(true);
    });

    it.concurrent(
        'spots a plain 403 in a workspace (removed)',
        ({ expect }) => {
            expect(hintsWorkspaceGone(rejected(403, 'Forbidden', 'w1'))).toBe(
                true,
            );
        },
    );

    it.concurrent('ignores a refusal outside working hours', ({ expect }) => {
        expect(
            hintsWorkspaceGone(rejected(403, 'OutsideWorkHours', 'w1')),
        ).toBe(false);
    });

    it.concurrent('ignores other statuses', ({ expect }) => {
        expect(hintsWorkspaceGone(rejected(401, 'Unauthorized', 'w1'))).toBe(
            false,
        );
        expect(hintsWorkspaceGone(rejected(500, 'Internal', 'w1'))).toBe(false);
    });

    it.concurrent('ignores requests outside a workspace', ({ expect }) => {
        expect(hintsWorkspaceGone(rejected(404, 'NotFound'))).toBe(false);
    });

    it.concurrent(
        'ignores a request sent signed out (after logging out)',
        ({ expect }) => {
            expect(
                hintsWorkspaceGone(rejected(403, 'Forbidden', 'w1', null)),
            ).toBe(false);
            expect(
                hintsWorkspaceGone(rejected(404, 'NotFound', 'w1', null)),
            ).toBe(false);
        },
    );

    it.concurrent('ignores what is not an HTTP error', ({ expect }) => {
        expect(hintsWorkspaceGone(undefined)).toBe(false);
        expect(hintsWorkspaceGone(new Error('network'))).toBe(false);
    });
});

describe('sentSignedIn', () => {
    it.concurrent('spots a request sent with a token', ({ expect }) => {
        expect(sentSignedIn(rejected(403, 'Forbidden', 'w1'))).toBe(true);
    });

    it.concurrent('spots one sent without', ({ expect }) => {
        expect(sentSignedIn(rejected(403, 'Forbidden', 'w1', null))).toBe(
            false,
        );
        expect(sentSignedIn(new Error('network'))).toBe(false);
        expect(sentSignedIn(undefined)).toBe(false);
    });
});
