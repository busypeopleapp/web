import { itemLabelsOf, knownLabelIds } from '@busypeople/lib/labels/items';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';

import { describe, expect, it } from 'vitest';

const value = (id: string, position: number) => ({
    color: '#6b7280',
    id,
    name: id,
    position,
    short: null,
});

const categories: ILabelCategoryValues[] = [
    {
        color: '#6b7280',
        id: 'p',
        multiple: false,
        name: 'priority',
        priority: 0,
        short: null,
        values: [value('low', 0), value('high', 1)],
    },
    {
        color: '#6b7280',
        id: 'a',
        multiple: true,
        name: 'area',
        priority: 3,
        short: null,
        values: [value('api', 0), value('web', 1)],
    },
];

describe('item labels', () => {
    it('reads ids in display order, with their category', () => {
        const labels = itemLabelsOf(['web', 'high', 'api'], categories);
        expect(
            labels.map((l) => `${l.category.name}::${l.value.name}`),
        ).toEqual(['priority::high', 'area::api', 'area::web']);
        expect(labels[0]!.id).toBe('high');
    });

    it('leaves out values no longer there', () => {
        expect(knownLabelIds(['gone', 'api'], categories)).toEqual(['api']);
        expect(knownLabelIds([], categories)).toEqual([]);
    });
});
