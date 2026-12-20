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
        expect(settingValueError({ type }, value) === undefined).toBe(valid);
    });

    it.concurrent.for<[string, null | string, null | string, string, boolean]>([
        [T.Uint16, '1', '65535', '587', true],
        [T.Uint16, '1', '65535', '0', false],
        [T.Int32, '1', null, '1', true],
        [T.Int32, '1', null, '0', false],
        [T.Int32, null, '10', '11', false],
        [T.Float64, '0', '1', '0.5', true],
        [T.Float64, '0', '1', '1.5', false],
        // A duration in nanoseconds: 1 s to 1 h.
        [T.Duration, '1000000000', '3600000000000', '60000000000', true],
        [T.Duration, '1000000000', '3600000000000', '500000000', false],
        [T.Duration, '1000000000', '3600000000000', '7200000000000', false],
        // A bound past the safe integers, compared exactly.
        [T.Uint64, null, '18446744073709551615', '9007199254740991', true],
    ])(
        '%s from %s to %s: %j valid: %s',
        ([type, min, max, value, valid], { expect }) => {
            expect(
                settingValueError({ max, min, type }, value) === undefined,
            ).toBe(valid);
        },
    );

    it.concurrent('says the bounds in the message given', ({ expect }) => {
        const messages = {
            range: (min: null | string, max: null | string) =>
                `${min ?? '…'}–${max ?? '…'}`,
            values: () => 'one of',
        };
        expect(
            settingValueError(
                { max: '10', min: '1', type: T.Int32 },
                '11',
                messages,
            ),
        ).toBe('1–10');
        expect(
            settingValueError({ min: '1', type: T.Int32 }, '0', messages),
        ).toBe('1–…');
    });

    it.concurrent('takes only the values listed', ({ expect }) => {
        const rules = {
            type: T.String,
            values: [{ value: 'smtp' }, { value: 'log' }],
        };
        expect(settingValueError(rules, 'log')).toBeUndefined();
        expect(settingValueError(rules, 'mail')).toBe(
            'one of the values allowed',
        );
    });
});
