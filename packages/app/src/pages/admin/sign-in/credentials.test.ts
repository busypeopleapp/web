import {
    credentialKey,
    isCredentialSet,
    providerCredentials,
} from '@busypeople/app/pages/admin/sign-in/credentials';

import { describe, it } from 'vitest';

/** What the server gives for a sensitive setting, empty or not. */
const MASK = '**************';
const EDITED = '2026-12-23T00:00:00Z';

/** A provider's settings, by key, as listed. */
const settings = (
    provider: string,
    values: Record<string, { last_edited?: string; value: string }>,
) =>
    new Map(
        Object.entries(values).map(([field, s]) => [
            credentialKey(provider, field),
            s,
        ]),
    );

const secretOf = (provider: string) =>
    providerCredentials(provider).find((c) => c.sensitive)!;

describe('whether a credential is saved', () => {
    it('is not set on a new instance, though masked', ({ expect }) => {
        for (const [provider, field] of [
            ['google', 'client_secret'],
            ['apple', 'private_key'],
        ]) {
            const secret = secretOf(provider);
            expect(secret.field).toBe(field);
            const list = settings(provider, { [field]: { value: MASK } });
            expect(isCredentialSet(provider, secret, false, list)).toBe(false);
        }
    });

    it('is set once the provider is configured', ({ expect }) => {
        expect(
            isCredentialSet('google', secretOf('google'), true, new Map()),
        ).toBe(true);
    });

    it('is set when saved before the client ID', ({ expect }) => {
        const list = settings('google', {
            client_id: { value: '' },
            client_secret: { last_edited: EDITED, value: MASK },
        });
        expect(isCredentialSet('google', secretOf('google'), false, list)).toBe(
            true,
        );
    });

    it('is the one missing when only the others are set', ({ expect }) => {
        // Emptied elsewhere: edited, but with nothing in it.
        const list = settings('google', {
            client_id: { last_edited: EDITED, value: 'id' },
            client_secret: { last_edited: EDITED, value: MASK },
        });
        expect(isCredentialSet('google', secretOf('google'), false, list)).toBe(
            false,
        );
    });

    it('reads the others by their value', ({ expect }) => {
        const [id] = providerCredentials('google');
        const list = settings('google', { client_id: { value: 'id' } });
        expect(isCredentialSet('google', id, false, list)).toBe(true);
        expect(isCredentialSet('google', id, false, new Map())).toBe(false);
    });
});
