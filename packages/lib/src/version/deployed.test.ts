import {
    DEV_VERSION,
    isUpdateAvailable,
    readDeployedVersion,
} from '@busypeople/lib/version/deployed';

import { describe, expect, it } from 'vitest';

describe('readDeployedVersion', () => {
    it('reads the version', () => {
        expect(readDeployedVersion({ version: 'v0.5.0' })).toBe('v0.5.0');
    });

    it('gives null without one', () => {
        expect(readDeployedVersion(null)).toBeNull();
        expect(readDeployedVersion('<html>')).toBeNull();
        expect(readDeployedVersion({})).toBeNull();
        expect(readDeployedVersion({ version: '' })).toBeNull();
        expect(readDeployedVersion({ version: 5 })).toBeNull();
    });
});

describe('isUpdateAvailable', () => {
    it('is when another version is deployed, newer or older', () => {
        expect(isUpdateAvailable('v0.5.0', 'v0.5.1')).toBe(true);
        expect(isUpdateAvailable('v0.5.0', 'v0.4.0')).toBe(true);
    });

    it('is not for the same version, an unknown one or a dev build', () => {
        expect(isUpdateAvailable('v0.5.0', 'v0.5.0')).toBe(false);
        expect(isUpdateAvailable('v0.5.0', null)).toBe(false);
        expect(isUpdateAvailable(DEV_VERSION, 'v0.5.0')).toBe(false);
    });
});
