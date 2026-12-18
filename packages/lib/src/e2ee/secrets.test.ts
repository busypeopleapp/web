import {
    type IDeviceSecrets,
    type ISecretsBackend,
    newWrappingKey,
    sealedBackend,
    SecretsStore,
} from '@busypeople/lib/e2ee/secrets';

import { describe, it } from 'vitest';

function memory(): ISecretsBackend & { records: Map<string, Uint8Array> } {
    const records = new Map<string, Uint8Array>();
    return {
        get: (k) => Promise.resolve(records.get(k)),
        put: (k, v) => Promise.resolve(void records.set(k, v)),
        records,
        remove: (k) => Promise.resolve(void records.delete(k)),
    };
}

const secrets: IDeviceSecrets = {
    identity: {
        publicKey: Uint8Array.of(1, 2),
        secretKey: Uint8Array.of(3, 4),
        version: 2,
    },
    keyPackages: [],
    userId: 'u1',
};

describe('device secrets', () => {
    it('saves them encrypted and reads them back', async ({ expect }) => {
        const backend = memory();
        const store = new SecretsStore(
            sealedBackend(backend, await newWrappingKey()),
            'server',
        );
        await store.save(secrets);
        expect(await store.load('u1')).toEqual(secrets);
        // Nothing readable is stored.
        const raw = new TextDecoder().decode([...backend.records.values()][0]);
        expect(raw).not.toContain('identity');
        expect(await store.load('u2')).toBeUndefined();
        await store.remove('u1');
        expect(await store.load('u1')).toBeUndefined();
    });

    it('keeps servers apart, and needs the wrapping key', async ({
        expect,
    }) => {
        const backend = memory();
        const key = await newWrappingKey();
        await new SecretsStore(sealedBackend(backend, key), 'a').save(secrets);
        expect(
            await new SecretsStore(sealedBackend(backend, key), 'b').load('u1'),
        ).toBeUndefined();
        await expect(
            new SecretsStore(
                sealedBackend(backend, await newWrappingKey()),
                'a',
            ).load('u1'),
        ).rejects.toThrow();
    });

    it('keeps other records of the user apart from their secrets', async ({
        expect,
    }) => {
        const store = new SecretsStore(
            sealedBackend(memory(), await newWrappingKey()),
            'server',
        );
        await store.save(secrets);
        const group = { epochs: { 1: Uint8Array.of(9) }, state: 'x' };
        await store.saveRecord('u1', 'chat:c1', group);
        expect(await store.loadRecord('u1', 'chat:c1')).toEqual(group);
        expect(await store.loadRecord('u1', 'chat:c2')).toBeUndefined();
        expect(await store.load('u1')).toEqual(secrets);
        await store.removeRecord('u1', 'chat:c1');
        expect(await store.loadRecord('u1', 'chat:c1')).toBeUndefined();
    });
});
