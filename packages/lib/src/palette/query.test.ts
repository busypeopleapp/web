import {
    matchesPalette,
    parsePaletteQuery,
    taskNumberOf,
    taskSearchRequest,
    taskState,
} from '@busypeople/lib/palette/query';

import { describe, expect, it } from 'vitest';

describe('parsePaletteQuery', () => {
    it('reads the prefixes', () => {
        expect(parsePaletteQuery('> dark')).toEqual({
            mode: 'actions',
            text: 'dark',
        });
        expect(parsePaletteQuery('#42')).toEqual({ mode: 'task', text: '42' });
        expect(parsePaletteQuery('@ada')).toEqual({
            mode: 'people',
            text: 'ada',
        });
    });

    it('searches everything without one', () => {
        expect(parsePaletteQuery('  web  ')).toEqual({
            mode: 'all',
            text: 'web',
        });
        expect(parsePaletteQuery('')).toEqual({ mode: 'all', text: '' });
    });
});

describe('matchesPalette', () => {
    it('needs every word, in any case and accent', () => {
        expect(matchesPalette('web red', 'Website redesign')).toBe(true);
        expect(matchesPalette('equipe', 'Équipe produit')).toBe(true);
        expect(matchesPalette('web app', 'Website redesign')).toBe(false);
    });

    it('looks in the keywords, and matches all on empty text', () => {
        expect(matchesPalette('dark', 'Theme', ['dark', 'light'])).toBe(true);
        expect(matchesPalette('  ', 'Anything')).toBe(true);
    });
});

describe('taskNumberOf', () => {
    it('reads a number, with or without #', () => {
        expect(taskNumberOf('#42')).toBe(42);
        expect(taskNumberOf('128')).toBe(128);
        expect(taskNumberOf('web')).toBeNull();
        expect(taskNumberOf('42a')).toBeNull();
    });
});

describe('taskSearchRequest', () => {
    it('asks a short page in task mode, fewer without a prefix', () => {
        expect(taskSearchRequest(parsePaletteQuery('#deplo'))).toEqual({
            q: 'deplo',
            range: 'items=0-9',
        });
        expect(taskSearchRequest(parsePaletteQuery('  login bug '))).toEqual({
            q: 'login bug',
            range: 'items=0-4',
        });
        expect(taskSearchRequest(parsePaletteQuery('#128'))).toEqual({
            q: '128',
            range: 'items=0-9',
        });
        expect(taskSearchRequest(parsePaletteQuery('7'))).toEqual({
            q: '7',
            range: 'items=0-4',
        });
    });

    it('asks nothing without a letter or digit', () => {
        for (const typed of ['', '#', '#  ', '# !!', '!!', '--']) {
            expect(taskSearchRequest(parsePaletteQuery(typed))).toBeNull();
        }
        // One letter, no prefix: too little.
        expect(taskSearchRequest(parsePaletteQuery('a'))).toBeNull();
        // One letter in task mode: asked.
        expect(taskSearchRequest(parsePaletteQuery('#a'))).not.toBeNull();
    });

    it('asks nothing for actions or people', () => {
        expect(taskSearchRequest(parsePaletteQuery('>deploy'))).toBeNull();
        expect(taskSearchRequest(parsePaletteQuery('@deploy'))).toBeNull();
    });
});

describe('taskState', () => {
    it('says why a task is not open', () => {
        expect(taskState({})).toBeNull();
        expect(taskState({ completed_at: '2026-12-01T10:00:00Z' })).toBe(
            'completed',
        );
        expect(
            taskState({ closed: true, completed_at: '2026-12-01T10:00:00Z' }),
        ).toBe('closed');
        expect(
            taskState({ archived_at: '2026-12-02T10:00:00Z', closed: true }),
        ).toBe('archived');
    });
});
