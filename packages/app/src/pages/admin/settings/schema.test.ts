import { settingValueError } from '@busypeople/app/pages/admin/settings/schema';
import { SettingsSettingOutputTypeEnum as T } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/admin/settings/schema', () => {
    it.concurrent.for<[string, string, boolean]>([
        [T.Uint8, '255', true],
        [T.Uint8, '256', false],
        [T.Uint8, '-1', false],
        [T.Uint8, '', false],
        [T.Uint8, 'abc', false],
        [T.Int16, '-32768', true],
        [T.Int16, '1.5', false],
        [T.Int64, '123456789', true],
        [T.Uint64, '-5', false],
        [T.Float64, '0.25', true],
        [T.Float64, 'x', false],
        [T.Bool, 'true', true],
        [T.Bool, 'yes', false],
        [T.Uuid, '0195f3a2-7c4e-7b1a-9f00-1a2b3c4d5e6f', true],
        [T.Uuid, 'nope', false],
        [T.NullUuid, '', true],
        [T.Duration, '86400000000000', true],
        [T.Duration, '1 day', false],
        [T.Time, '', false],
        [T.String, '', true],
    ])('%s %j valid: %s', ([type, value, valid], { expect }) => {
        expect(settingValueError(type, value) === undefined).toBe(valid);
    });
});
