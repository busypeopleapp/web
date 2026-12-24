import {
    DEFAULT_PURGE_DAYS,
    deleteConfirmSchema,
    isAssigningStorage,
    keepLocale,
    LOCALE_DEFAULT,
    LOCALE_UNKNOWN,
    parsePurgeDays,
    purgeDate,
    PLAN_NONE,
    STORAGE_NONE,
    toWorkspacePatchInput,
    toWorkspacePostInput,
    workspaceFormSchema,
    workspaceFormValues,
} from '@busypeople/app/pages/admin/workspaces/schema';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const PLAN_A = '0d4b8a43-7a51-4b8e-9d0c-1f0e6a1f2b3c';
const PLAN_B = '5e2f1c9a-3b7d-4c8e-a1f0-9b8c7d6e5f4a';
const STORAGE = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

const workspace = {
    description: 'Team space',
    id: 'w1',
    locale: 'fr_FR',
    name: 'Team',
    plan: PLAN_A,
    slug: 'team',
    storage: null,
    url: '',
} as WorkspacesWorkspaceOutput;

describe.concurrent('@busypeople/app/pages/admin/workspaces/schema', () => {
    it.concurrent(
        'starts a new workspace empty, without plan',
        ({ expect }) => {
            expect(workspaceFormValues()).toEqual({
                description: '',
                locale: LOCALE_DEFAULT,
                name: '',
                plan: PLAN_NONE,
                slug: '',
                storage: null,
            });
        },
    );

    it.concurrent('fills the form from a workspace', ({ expect }) => {
        const values = workspaceFormValues(workspace);
        expect(values.name).toBe('Team');
        expect(values.plan).toBe(PLAN_A);
    });

    it.concurrent('requires a name', ({ expect }) => {
        const result = workspaceFormSchema.safeParse({
            ...workspaceFormValues(),
            name: '  ',
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual(['name']);
    });

    it.concurrent('takes no plan, or a plan id', ({ expect }) => {
        const values = { ...workspaceFormValues(), name: 'A' };
        expect(workspaceFormSchema.safeParse(values).success).toBe(true);
        expect(
            workspaceFormSchema.safeParse({ ...values, plan: PLAN_A }).success,
        ).toBe(true);
        const result = workspaceFormSchema.safeParse({
            ...values,
            plan: 'nope',
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual(['plan']);
    });

    it.concurrent('applies the API rules', ({ expect }) => {
        const values = workspaceFormValues(workspace);
        expect(
            workspaceFormSchema.safeParse({ ...values, name: 'a'.repeat(65) })
                .success,
        ).toBe(false);
        expect(
            workspaceFormSchema.safeParse({ ...values, slug: 'a'.repeat(129) })
                .success,
        ).toBe(false);
        expect(
            workspaceFormSchema.safeParse({ ...values, storage: 'nope' })
                .success,
        ).toBe(false);
        expect(
            workspaceFormSchema.safeParse({ ...values, storage: STORAGE_NONE })
                .success,
        ).toBe(true);
    });

    it.concurrent('builds the create request', ({ expect }) => {
        const values = { ...workspaceFormValues(), name: 'New' };
        // No default: left out, the server gives it the first one set later.
        expect(toWorkspacePostInput(values)).toEqual({ name: 'New' });
        expect(
            toWorkspacePostInput({ ...values, storage: STORAGE_NONE }),
        ).toEqual({ name: 'New' });
        expect(toWorkspacePostInput({ ...values, storage: STORAGE })).toEqual({
            name: 'New',
            storage: STORAGE,
        });
        expect(toWorkspacePostInput(values, STORAGE)).toEqual({
            name: 'New',
            storage: STORAGE,
        });
        expect(
            toWorkspacePostInput(
                {
                    description: 'D',
                    locale: 'fr_FR',
                    name: 'New',
                    plan: PLAN_A,
                    slug: 'new',
                    storage: STORAGE_NONE,
                },
                STORAGE,
            ),
        ).toEqual({
            description: 'D',
            locale: 'fr_FR',
            name: 'New',
            no_storage: true,
            plan: PLAN_A,
            slug: 'new',
        });
    });

    it.concurrent('sends only what changed when updating', ({ expect }) => {
        const values = workspaceFormValues(workspace);
        expect(toWorkspacePatchInput(values, workspace)).toEqual({});

        expect(
            toWorkspacePatchInput(
                { ...values, plan: PLAN_B, slug: 'team-2' },
                workspace,
            ),
        ).toEqual({ plan: PLAN_B, slug: 'team-2' });

        expect(
            toWorkspacePatchInput({ ...values, plan: PLAN_NONE }, workspace),
        ).toEqual({ remove_plan: true });
        // Already without one: nothing to remove.
        expect(
            toWorkspacePatchInput(
                { ...values, plan: PLAN_NONE },
                { ...workspace, plan: undefined },
            ),
        ).toEqual({});
    });

    it.concurrent('sends the language only when changed', ({ expect }) => {
        const values = workspaceFormValues(workspace);
        expect(values.locale).toBe('fr_FR');
        expect(
            toWorkspacePatchInput({ ...values, locale: 'en_US' }, workspace),
        ).toEqual({ locale: 'en_US' });
    });

    it.concurrent('never sends a language it does not know', ({ expect }) => {
        // Left out by the route, or of a newer server.
        for (const locale of [undefined, 'xx_XX']) {
            const unknown = { ...workspace, locale };
            const values = workspaceFormValues(unknown);
            expect(values.locale).toBe(LOCALE_UNKNOWN);
            expect(workspaceFormSchema.safeParse(values).success).toBe(true);
            expect(toWorkspacePatchInput(values, unknown)).toEqual({});
            expect(
                toWorkspacePatchInput({ ...values, locale: 'en_US' }, unknown),
            ).toEqual({ locale: 'en_US' });
        }
    });

    it.concurrent('keeps the language a route leaves out', ({ expect }) => {
        const without = { ...workspace, locale: undefined };
        expect(keepLocale(without, workspace).locale).toBe('fr_FR');
        expect(keepLocale(workspace, { locale: 'en_US' }).locale).toBe('fr_FR');
        expect(keepLocale(without, {})).toBe(without);
    });

    it.concurrent('empties the description', ({ expect }) => {
        const values = { ...workspaceFormValues(workspace), description: '' };
        expect(toWorkspacePatchInput(values, workspace)).toEqual({
            description: '',
        });
        // Already without one: nothing to send.
        expect(
            toWorkspacePatchInput(values, {
                ...workspace,
                description: '',
            }),
        ).toEqual({});
    });

    it.concurrent('assigns a storage only when there is none', ({ expect }) => {
        const values = workspaceFormValues(workspace);
        expect(isAssigningStorage(values, workspace)).toBe(false);
        expect(isAssigningStorage({ storage: STORAGE_NONE }, workspace)).toBe(
            false,
        );
        expect(
            toWorkspacePatchInput({ ...values, storage: STORAGE }, workspace),
        ).toEqual({ storage: STORAGE });
        expect(
            toWorkspacePatchInput(
                { ...values, storage: STORAGE },
                { ...workspace, storage: STORAGE },
            ),
        ).toEqual({});
    });
});

describe('workspace deletion', () => {
    it.concurrent('reads the purge delay, or its default', ({ expect }) => {
        expect(parsePurgeDays('7')).toBe(7);
        expect(parsePurgeDays(undefined)).toBe(DEFAULT_PURGE_DAYS);
        expect(parsePurgeDays('')).toBe(DEFAULT_PURGE_DAYS);
        expect(parsePurgeDays('0')).toBe(DEFAULT_PURGE_DAYS);
        expect(parsePurgeDays('2.5')).toBe(DEFAULT_PURGE_DAYS);
    });

    it.concurrent(
        'purges a deleted workspace after the delay',
        ({ expect }) => {
            expect(
                purgeDate({ deleted_at: '2026-12-13T10:00:00Z' }, 30)
                    ?.toUTC()
                    .toISO(),
            ).toBe('2027-01-12T10:00:00.000Z');
            expect(purgeDate({ deleted_at: null }, 30)).toBeNull();
            expect(purgeDate({}, 30)).toBeNull();
            expect(purgeDate({ deleted_at: 'not a date' }, 30)).toBeNull();
        },
    );

    it.concurrent('confirms with the slug typed again', ({ expect }) => {
        const schema = deleteConfirmSchema('acme', 'no match');
        expect(schema.safeParse({ slug: 'acme' }).success).toBe(true);
        expect(schema.safeParse({ slug: ' acme ' }).success).toBe(true);
        const wrong = schema.safeParse({ slug: 'Acme' });
        expect(wrong.success).toBe(false);
        expect(wrong.error?.issues[0]?.message).toBe('no match');
    });
});
