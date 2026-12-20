import {
    formatQuota,
    intWithin,
    quotaLevel,
    settingControl,
    valueLabel,
} from '@busypeople/app/pages/workspace/settings/format';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/app/pages/workspace/settings/format', () => {
    it.concurrent('formats each unit of quota', ({ expect }) => {
        expect(formatQuota('count', 12345, 'en-US')).toBe('12,345');
        expect(formatQuota('bytes', 11_640_802, 'en-US')).toMatch(/MB$/);
        expect(formatQuota('seconds', 47_595, 'en-US')).toBe('13 hr, 13 min');
        expect(formatQuota('seconds', 7200, 'en-US')).toBe('2 hr');
        expect(formatQuota('seconds', 90, 'en-US')).toBe('2 min');
        // French spaces its units with a narrow no-break space.
        expect(formatQuota('seconds', 7200, 'fr-FR')).toBe('2\u202fh');
    });

    it.concurrent('tells how full a quota is', ({ expect }) => {
        expect(quotaLevel(5, null)).toBe('ok');
        expect(quotaLevel(null, 10)).toBe('ok');
        expect(quotaLevel(7, 10)).toBe('ok');
        expect(quotaLevel(8, 10)).toBe('near');
        expect(quotaLevel(10, 10)).toBe('full');
        expect(quotaLevel(12, 10)).toBe('full');
    });

    it.concurrent('checks a whole number against its bounds', ({ expect }) => {
        expect(intWithin('10', 3, 50)).toBe(true);
        expect(intWithin('2', 3, 50)).toBe(false);
        expect(intWithin('51', 3, 50)).toBe(false);
        expect(intWithin('4.5', 3, 50)).toBe(false);
        expect(intWithin('', 3, 50)).toBe(false);
        expect(intWithin('7', null, undefined)).toBe(true);
    });

    it.concurrent('picks the control the server describes', ({ expect }) => {
        const values = [{ label: 'Français', value: 'fr_FR' }];
        expect(settingControl({ kind: 'bool' })).toBe('switch');
        expect(settingControl({ kind: 'string', values })).toBe('values');
        // An empty list is no choice: a plain field.
        expect(settingControl({ kind: 'string', values: [] })).toBe('input');
        expect(settingControl({ format: 'timezone', kind: 'string' })).toBe(
            'timezone',
        );
        expect(settingControl({ format: 'domains', kind: 'string' })).toBe(
            'domains',
        );
        expect(settingControl({ format: 'other', kind: 'string' })).toBe(
            'input',
        );
        expect(settingControl({ kind: 'int' })).toBe('input');
    });

    it.concurrent('reads a value by its label', ({ expect }) => {
        const values = [
            { label: 'Français', value: 'fr_FR' },
            { value: 'en_US' },
        ];
        expect(valueLabel(values, 'fr_FR')).toBe('Français');
        expect(valueLabel(values, 'en_US')).toBe('en_US');
        expect(valueLabel(values, 'de_DE')).toBe('de_DE');
        expect(valueLabel(undefined, 'x')).toBe('x');
    });
});
