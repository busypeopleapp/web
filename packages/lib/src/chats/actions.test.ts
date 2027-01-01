import {
    actionName,
    isActionExpired,
    isAdminAction,
    messageActions,
    nextActionExpiry,
} from '@busypeople/lib/chats/actions';

import { describe, it } from 'vitest';

const ID = '01a2c0b8-d5a8-70a8-902e-0fabb859ec76';
const CALENDAR = '01a2c0b8-d5a8-70a8-902e-0fabb859ec77';
const name = { en_US: 'Open', fr_FR: 'Ouvrir' };

/** The buttons read from one, with this target and these fields. */
const read = (target: unknown, fields: object = {}) =>
    messageActions({ actions: [{ name, target, ...fields }] });

describe('messageActions', () => {
    it.concurrent('reads none from an older server', ({ expect }) => {
        for (const payload of [
            undefined,
            null,
            {},
            { voice: {} },
            { actions: null },
            { actions: {} },
        ]) {
            expect(messageActions(payload)).toEqual([]);
        }
    });

    it.concurrent('reads each target', ({ expect }) => {
        const targets = [
            { id: ID, type: 'page' },
            { id: ID, type: 'chat' },
            { id: ID, type: 'project' },
            { number: 12, type: 'task' },
            { calendar: CALENDAR, id: ID, type: 'event' },
            { type: 'reminders' },
            { type: 'settings' },
            { type: 'integration' },
            { key: 'approve', type: 'callback' },
            { key: 'refuse', type: 'form' },
            { form: { version: 1 }, key: 'refuse', type: 'form' },
            { type: 'url', url: 'https://example.com/a' },
        ];
        for (const target of targets) {
            expect(read(target)).toEqual([{ name, once: false, target }]);
        }
    });

    it.concurrent('leaves out what it does not know', ({ expect }) => {
        for (const target of [
            undefined,
            null,
            'page',
            {},
            { id: ID, type: 'spreadsheet' },
            { type: 'page' },
            { id: '../workspace/settings', type: 'page' },
            { id: ID, type: 'task' },
            { number: '12', type: 'task' },
            { number: -1, type: 'task' },
            { id: ID, type: 'event' },
            { type: 'callback' },
            { key: '', type: 'callback' },
            { type: 'form' },
            { type: 'url' },
        ]) {
            expect(read(target)).toEqual([]);
        }
        const target = { type: 'reminders' };
        for (const wrong of [
            null,
            { target },
            { name: 'Open', target },
            { name: {}, target },
            { name: { en_US: ' ' }, target },
            { name: { fr_FR: 'Ouvrir' }, target },
            { expires_at: 'soon', name, target },
        ]) {
            expect(messageActions({ actions: [wrong] })).toEqual([]);
        }
    });

    it.concurrent('only opens https addresses', ({ expect }) => {
        for (const url of [
            'http://example.com',
            'javascript:alert(1)',
            'data:text/html,x',
            '//example.com',
            '/chats',
            'https://bank.example.com@example.net/',
            'https://',
        ]) {
            expect(read({ type: 'url', url })).toEqual([]);
        }
    });

    it.concurrent('keeps the others, five at most', ({ expect }) => {
        const good = { name, target: { type: 'reminders' } };
        expect(
            messageActions({ actions: [good, { name }, good] }),
        ).toHaveLength(2);
        expect(
            messageActions({ actions: Array.from({ length: 9 }, () => good) }),
        ).toHaveLength(5);
    });

    it.concurrent('reads the state of a callback', ({ expect }) => {
        const target = { key: 'approve', type: 'callback' };
        const at = '2026-12-29T10:00:00Z';
        const [action] = read(target, {
            expires_at: '2027-01-05T10:00:00Z',
            once: true,
            style: 'primary',
            used: { at, by: ID },
        });
        expect(action).toEqual({
            expiresAt: '2027-01-05T10:00:00Z',
            name,
            once: true,
            style: 'primary',
            target,
            used: { at, by: ID },
        });
        // Whoever used it left, their data erased.
        expect(read(target, { used: { at, by: null } })[0]).toMatchObject({
            used: { at, by: null },
        });
        // An unknown style is plain; the others are never "used".
        const [link] = read(
            { type: 'reminders' },
            { once: true, style: 'neon', used: { at, by: ID } },
        );
        expect(link).toEqual({
            name,
            once: false,
            target: { type: 'reminders' },
        });
    });
});

describe('the icon of a button', () => {
    const target = { type: 'reminders' };
    const left = { name: 'arrow-down-0-1', position: 'left' };

    it.concurrent('is on the left unless it says right', ({ expect }) => {
        const name = left.name;
        for (const [icon, wanted] of [
            [{ name }, left],
            [{ name, position: 'left' }, left],
            [
                { name, position: 'right' },
                { name, position: 'right' },
            ],
            [{ name, position: 'top' }, left],
            [{ name, position: null }, left],
            [{ color: 'red', name }, left],
        ]) {
            expect(read(target, { icon })[0].icon).toEqual(wanted);
        }
    });

    it.concurrent('never hides the button when it is wrong', ({ expect }) => {
        for (const icon of [
            undefined,
            null,
            'bot',
            [],
            {},
            { position: 'right' },
            { name: 1 },
            { name: '' },
            { name: 'ArrowRight' },
            { name: 'bot\n' },
            { name: 'https://example.com/icon.svg' },
            { name: 'a'.repeat(65) },
        ]) {
            expect(read(target, { icon })).toEqual([
                { name, once: false, target },
            ]);
        }
        expect(
            read(target, { icon: { name: 'a'.repeat(64) } })[0].icon,
        ).toBeDefined();
    });

    it.concurrent('stays on a disabled one', ({ expect }) => {
        expect(
            messageActions({
                actions: [
                    { disabled: true, icon: { name: left.name }, name },
                    { disabled: true, icon: { name: 'No' }, name },
                ],
            }),
        ).toEqual([
            { disabled: true, icon: left, name },
            { disabled: true, name },
        ]);
    });
});

describe('a disabled button', () => {
    it.concurrent('is read without a target', ({ expect }) => {
        const normal = { name, target: { type: 'reminders' } };
        expect(
            messageActions({
                actions: [
                    { disabled: true, name, style: 'info' },
                    normal,
                    { disabled: true, name },
                    { disabled: false, ...normal },
                ],
            }),
        ).toEqual([
            { disabled: true, name, style: 'info' },
            { ...normal, once: false },
            { disabled: true, name },
            { ...normal, once: false },
        ]);
    });

    it.concurrent('keeps nothing but its looks', ({ expect }) => {
        expect(
            read(
                { type: 'settings' },
                {
                    disabled: true,
                    expires_at: 'soon',
                    once: true,
                    style: 'neon',
                },
            ),
        ).toEqual([{ disabled: true, name }]);
    });

    it.concurrent('is said to be one, and has a name', ({ expect }) => {
        for (const wrong of [
            { name },
            { disabled: false, name },
            { disabled: 'true', name },
            { disabled: true },
            { disabled: true, name: { fr_FR: 'Ouvrir' } },
        ]) {
            expect(messageActions({ actions: [wrong] })).toEqual([]);
        }
    });

    it.concurrent('is for everyone, and never expires', ({ expect }) => {
        const [action] = messageActions({
            actions: [{ disabled: true, name }],
        });
        expect(isAdminAction(action)).toBe(false);
        expect(isActionExpired(action, Number.MAX_SAFE_INTEGER)).toBe(false);
        expect(nextActionExpiry([action], 0)).toBeNull();
        expect(actionName(action, 'fr_FR')).toBe('Ouvrir');
    });
});

describe('the buttons read', () => {
    it.concurrent('are named in the reader’s language', ({ expect }) => {
        const [action] = read({ type: 'reminders' });
        expect(actionName(action, 'fr_FR')).toBe('Ouvrir');
        expect(actionName(action, 'de_DE')).toBe('Open');
        expect(actionName(action, 'toString')).toBe('Open');
        expect(actionName(action)).toBe('Open');
    });

    it.concurrent('expire', ({ expect }) => {
        const at = (expires_at?: string) =>
            read({ type: 'reminders' }, { expires_at })[0];
        const now = Date.parse('2027-01-01T00:00:00Z');
        const past = at('2026-12-31T00:00:00Z');
        const soon = at('2027-01-01T00:00:01Z');
        const later = at('2027-01-02T00:00:00Z');
        expect(isActionExpired(past, now)).toBe(true);
        expect(isActionExpired(soon, now)).toBe(false);
        expect(isActionExpired(soon, now + 1000)).toBe(true);
        expect(isActionExpired(at(), now)).toBe(false);
        expect(nextActionExpiry([later, past, soon, at()], now)).toBe(
            now + 1000,
        );
        expect(nextActionExpiry([past, at()], now)).toBeNull();
    });

    it.concurrent('are for admins when they manage it', ({ expect }) => {
        const admin = (type: string) => isAdminAction(read({ type })[0]);
        expect(admin('settings')).toBe(true);
        expect(admin('integration')).toBe(true);
        expect(admin('reminders')).toBe(false);
    });
});
