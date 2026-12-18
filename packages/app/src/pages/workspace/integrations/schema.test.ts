import {
    addSchema,
    asSwitch,
    manifestProblems,
    offSwitch,
    sortAdded,
    toPreviewInput,
    webhookTrouble,
} from '@busypeople/app/pages/workspace/integrations/schema';

import { describe, it } from 'vitest';

/** An error as the API client rejects it. */
function serviceError(
    status: number,
    data: { details?: string[]; message: string; type: string },
) {
    return { response: { data, status } };
}

describe.concurrent(
    '@busypeople/app/pages/workspace/integrations/schema',
    () => {
        it('needs a manifest URL', ({ expect }) => {
            expect(addSchema.safeParse({ manifest_url: '' }).success).toBe(
                false,
            );
            expect(
                addSchema.safeParse({
                    manifest_url: 'https://hello.example.com/manifest.json',
                }).success,
            ).toBe(true);
        });

        it('trims the URL it sends', ({ expect }) => {
            expect(
                toPreviewInput({ manifest_url: '  https://a.example/m.json ' }),
            ).toEqual({ manifest_url: 'https://a.example/m.json' });
        });

        it('reads the switch an IntegrationsOff names', ({ expect }) => {
            expect(
                offSwitch(
                    serviceError(403, {
                        details: ['workspace'],
                        message: 'Integrations are off',
                        type: 'IntegrationsOff',
                    }),
                ),
            ).toBe('workspace');
            expect(
                offSwitch(
                    serviceError(403, {
                        message: 'Forbidden',
                        type: 'Forbidden',
                    }),
                ),
            ).toBeNull();
            expect(offSwitch(new Error('network'))).toBeNull();
        });

        it('knows the switches', ({ expect }) => {
            expect(asSwitch('plan')).toBe('plan');
            expect(asSwitch('other')).toBeNull();
            expect(asSwitch(null)).toBeNull();
        });

        it('lists the problems of an invalid manifest', ({ expect }) => {
            expect(
                manifestProblems(
                    serviceError(422, {
                        details: ['scopes: unknown scope "x"'],
                        message: 'Invalid manifest',
                        type: 'InvalidManifest',
                    }),
                ),
            ).toEqual(['scopes: unknown scope "x"']);
            expect(
                manifestProblems(
                    serviceError(422, {
                        message: 'Invalid manifest',
                        type: 'InvalidManifest',
                    }),
                ),
            ).toEqual(['Invalid manifest']);
            expect(
                manifestProblems(
                    serviceError(422, {
                        message: 'Unreachable',
                        type: 'ManifestUnreachable',
                    }),
                ),
            ).toBeNull();
        });

        it('tells a webhook in trouble', ({ expect }) => {
            expect(webhookTrouble({ state: 'active', webhook: null })).toBe(
                false,
            );
            expect(
                webhookTrouble({
                    state: 'active',
                    webhook: {
                        dropped: 0,
                        failing_since: '2026-12-01T00:00:00Z',
                        paused_at: null,
                        pending: 3,
                        state: 'active',
                    },
                }),
            ).toBe(true);
            expect(
                webhookTrouble({ state: 'webhooks_paused', webhook: null }),
            ).toBe(true);
        });

        it('puts the added scopes first', ({ expect }) => {
            expect(
                sortAdded(['a:read', 'b:read', 'c:write'], ['c:write']),
            ).toEqual(['c:write', 'a:read', 'b:read']);
        });
    },
);
