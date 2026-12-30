import {
    hasReminderDetails,
    reminderPermissions,
    reminderState,
} from '@busypeople/lib/reminders/rules';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const reminder = (
    changes: Partial<DocumentsReminderOutput> = {},
): DocumentsReminderOutput =>
    ({
        created_by: 'me',
        description: null,
        disabled: false,
        done: false,
        note: 'Call Ann',
        sent: false,
        source: 'note',
        user: 'me',
        ...changes,
    }) as DocumentsReminderOutput;

describe.concurrent('@busypeople/lib/reminders/rules', () => {
    it.concurrent('tells where a reminder stands', ({ expect }) => {
        expect(reminderState(reminder())).toBe('waiting');
        expect(reminderState(reminder({ sent: true }))).toBe('sent');
        expect(reminderState(reminder({ disabled: true }))).toBe('off');
        expect(reminderState(reminder({ done: true, sent: true }))).toBe(
            'done',
        );
    });

    it.concurrent('allows all on one’s own, until it’s sent', ({ expect }) => {
        for (const source of ['chat', 'note']) {
            expect(reminderPermissions(reminder({ source }), 'me')).toEqual({
                disable: true,
                done: true,
                edit: true,
                enable: false,
            });
        }
        expect(reminderPermissions(reminder({ sent: true }), 'me')).toEqual({
            disable: false,
            done: true,
            edit: false,
            enable: false,
        });
    });

    it.concurrent('edits none of a page, nor of someone else', ({ expect }) => {
        for (const changes of [
            { created_by: null, source: 'mention' },
            { created_by: null, source: 'todo' },
            { created_by: 'ann' },
        ]) {
            const can = reminderPermissions(reminder(changes), 'me');
            expect([can.edit, can.done]).toEqual([false, true]);
        }
        const todo = reminder({ created_by: null, source: 'todo' });
        expect(reminderPermissions(todo, 'me').disable).toBe(false);
    });

    it.concurrent(
        'allows nothing on someone else’s, nor when read-only',
        ({ expect }) => {
            const none = {
                disable: false,
                done: false,
                edit: false,
                enable: false,
            };
            expect(
                reminderPermissions(reminder({ user: 'ann' }), 'me'),
            ).toEqual(none);
            expect(reminderPermissions(reminder(), 'me', true)).toEqual(none);
            expect(reminderPermissions(reminder(), undefined)).toEqual(none);
        },
    );

    it.concurrent('turns one back on while it’s to come', ({ expect }) => {
        const now = Date.parse('2026-12-01T09:00:00Z');
        const can = (changes: Partial<DocumentsReminderOutput>) =>
            reminderPermissions(
                reminder({
                    disabled: true,
                    due_at: '2026-12-03T09:00:00Z',
                    ...changes,
                }),
                'me',
                false,
                now,
            );
        expect([can({}).enable, can({}).disable]).toEqual([true, false]);
        expect(can({ source: 'todo' }).enable).toBe(true);
        expect(can({ due_at: '2026-11-30T09:00:00Z' }).enable).toBe(false);
        expect(can({ disabled: false }).enable).toBe(false);
        expect(can({ done: true }).enable).toBe(false);
        expect(can({ user: 'ann' }).enable).toBe(false);
    });

    it.concurrent('edits none of an older server’s', ({ expect }) => {
        const old = reminder({ description: undefined });
        expect(hasReminderDetails(old)).toBe(false);
        expect(hasReminderDetails(reminder())).toBe(true);
        expect(reminderPermissions(old, 'me')).toEqual({
            disable: true,
            done: true,
            edit: false,
            enable: false,
        });
    });
});
