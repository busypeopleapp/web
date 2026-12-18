import {
    blockFromHash,
    blockHash,
    blockSelector,
    hashSelector,
    todoHash,
} from '@busypeople/lib/documents/blocks';

import { describe, expect, it } from 'vitest';

const ID = '019dc42a-dcd6-71e8-b8bc-2237aaca3dc1';

describe('blockHash', () => {
    it('leads to a block', () => {
        expect(blockHash(ID)).toBe(`#block-${ID}`);
    });

    it('is empty for no id or a bad one', () => {
        expect(blockHash(null)).toBe('');
        expect(blockHash('')).toBe('');
        expect(blockHash('a"b')).toBe('');
    });
});

describe('blockFromHash', () => {
    it('reads the block of a hash', () => {
        expect(blockFromHash(`#block-${ID}`)).toBe(ID);
    });

    it('ignores other hashes and bad ids', () => {
        expect(blockFromHash('')).toBeNull();
        expect(blockFromHash('#top')).toBeNull();
        expect(blockFromHash('#block-')).toBeNull();
        expect(blockFromHash('#block-a%22b')).toBeNull();
    });
});

describe('blockSelector', () => {
    it('selects the block element', () => {
        expect(blockSelector(ID)).toBe(`[data-busypeople\\.id="${ID}"]`);
    });

    it('refuses an id that would break the selector', () => {
        expect(blockSelector('a"]b')).toBeNull();
    });
});

describe('todoHash', () => {
    it("leads to a task's to-do, nothing for a bad id", () => {
        expect(todoHash(ID)).toBe(`#todo-${ID}`);
        expect(todoHash(null)).toBe('');
        expect(todoHash('a"b')).toBe('');
    });
});

describe('hashSelector', () => {
    it('selects a block, or the to-do linked to a task', () => {
        expect(hashSelector(`#block-${ID}`)).toBe(
            `[data-busypeople\\.id="${ID}"]`,
        );
        expect(hashSelector(`#todo-${ID}`)).toBe(
            `[data-type="taskItem"][data-task="${ID}"]`,
        );
    });

    it('ignores other hashes and bad ids', () => {
        expect(hashSelector('')).toBeNull();
        expect(hashSelector('#top')).toBeNull();
        expect(hashSelector('#todo-a"b')).toBeNull();
        expect(hashSelector('#todo-%E0%A4%A')).toBeNull();
    });
});
