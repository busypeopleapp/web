import { contentRange, isLastPage } from '@busypeople/lib/http/content-range';

import { AxiosHeaders } from 'axios';
import { describe, it } from 'vitest';

const page = (range: string) => ({
    headers: { 'content-range': range },
    status: 206,
});

describe.concurrent('contentRange()', () => {
    it.concurrent('reads both spellings', ({ expect }) => {
        expect(contentRange({ 'content-range': 'items 0-49/100' })).toEqual({
            end: 49,
            start: 0,
            total: 100,
        });
        expect(contentRange({ 'content-range': 'items=50-99/100' })).toEqual({
            end: 99,
            start: 50,
            total: 100,
        });
    });

    it.concurrent('reads axios headers', ({ expect }) => {
        const headers = new AxiosHeaders();
        headers.set('Content-Range', 'items 0-9/42');
        expect(contentRange(headers)?.total).toBe(42);
    });

    it.concurrent('reads an empty range and an unknown total', ({ expect }) => {
        expect(contentRange({ 'content-range': 'items */0' })).toEqual({
            end: null,
            start: null,
            total: 0,
        });
        expect(contentRange({ 'content-range': 'items 0-49/*' })?.total).toBe(
            null,
        );
    });

    it.concurrent('is null without a readable header', ({ expect }) => {
        expect(contentRange(undefined)).toBe(null);
        expect(contentRange({})).toBe(null);
        expect(contentRange({ 'content-range': 'bytes 0-1/2' })).toBe(null);
    });
});

describe.concurrent('isLastPage()', () => {
    it.concurrent('stops at the end of a full last page', ({ expect }) => {
        expect(isLastPage(page('items 0-49/100'), 50, 50)).toBe(false);
        expect(isLastPage(page('items=50-99/100'), 50, 50)).toBe(true);
        expect(isLastPage(page('items 0-49/50'), 50, 50)).toBe(true);
    });

    it.concurrent('stops on a short page', ({ expect }) => {
        expect(isLastPage(page('items 50-59/60'), 10, 50)).toBe(true);
    });

    it.concurrent('stops on a 200 and on nothing', ({ expect }) => {
        expect(isLastPage({ status: 200 }, 50, 50)).toBe(true);
        expect(isLastPage(page('items */0'), 0, 50)).toBe(true);
    });

    it.concurrent(
        'without a total, goes on only after a full page',
        ({ expect }) => {
            expect(isLastPage({ status: 206 }, 50, 50)).toBe(false);
            expect(isLastPage(page('items 0-49/*'), 50, 50)).toBe(false);
            expect(isLastPage({ status: 206 }, 20, 50)).toBe(true);
        },
    );
});
