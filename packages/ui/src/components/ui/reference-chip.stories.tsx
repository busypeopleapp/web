import type * as React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type {
    DocumentsApi,
    DocumentsResolveInput,
    DocumentsResolveOutput,
} from '@busypeople/server/client/api';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import ReferencesProvider from '@busypeople/ui/hooks/references/provider';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** What the server knows: one item of each kind and state. */
const answer: DocumentsResolveOutput = {
    documents: {
        d1: { access: 'edit', name: 'Specs', profile: 'page' },
        d2: {
            access: 'view',
            name: 'Old notes',
            profile: 'page',
            trashed: true,
        },
        d3: { restricted: true },
    },
    events: {},
    files: {},
    folders: { f1: { access: 'view', name: 'Design' } },
    groups: { g1: { members_count: 4, name: 'Designers' } },
    members: {
        m1: { first_name: 'Ada', last_name: 'Lovelace' },
        m2: { first_name: 'Alan', last_name: 'Turing', removed: true },
        m3: { deleted: true },
    },
    messages: {},
    projects: {
        p1: { name: 'Website', slug: 'website' },
        p2: { archived: true, name: 'Legacy', slug: 'legacy' },
    },
    tasks: {
        t1: { name: 'Write the specs', number: 12, project: 'p1' },
        t2: { completed: true, name: 'Kick-off', number: 3, project: 'p1' },
    },
};

const resolve = fn(async (_workspace: string, input: DocumentsResolveInput) => {
    // Only what was asked, as the server answers.
    const data: DocumentsResolveOutput = {
        documents: {},
        events: {},
        files: {},
        folders: {},
        groups: {},
        members: {},
        messages: {},
        projects: {},
        tasks: {},
    };
    const maps = {
        document: 'documents',
        event: 'events',
        file: 'files',
        folder: 'folders',
        group: 'groups',
        member: 'members',
        message: 'messages',
        project: 'projects',
        task: 'tasks',
    } as const;
    for (const ref of input.references) {
        const value = (answer[maps[ref.kind]] as Record<string, unknown>)[
            ref.id
        ];
        if (value) {
            (data[maps[ref.kind]] as Record<string, unknown>)[ref.id] = value;
        }
    }
    return { data };
});

const Link = ({
    children,
    className,
    href,
}: {
    children: React.ReactNode;
    className?: string;
    href: string;
}) => (
    <a className={className} href={href} onClick={(e) => e.preventDefault()}>
        {children}
    </a>
);

const connects = new Set<(info: IRealtimeConnection) => void>();
const onConnected = (listener: (info: IRealtimeConnection) => void) => {
    connects.add(listener);
    return () => connects.delete(listener);
};
/** Back after a cut, some changes missed for good or none. */
const reconnect = (missed: boolean) => {
    for (const listener of [...connects]) {
        listener({ missed, reconnected: true });
    }
};
/** Listeners of the realtime socket, to push frames from a story. */
const listeners = new Set<(frame: IRealtimeFrame) => void>();

const withReferences = (Story: React.ComponentType) => {
    resolve.mockClear();
    listeners.clear();
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                documents: {
                    documentsResolvePost: resolve,
                } as unknown as DocumentsApi,
                ready: true,
            }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <RealtimeContext.Provider
                    value={{
                        ...realtimeDefault,
                        onConnected,
                        subscribe: (listener) => {
                            listeners.add(listener);
                            return () => listeners.delete(listener);
                        },
                    }}
                >
                    <ReferencesProvider
                        href={(kind, id, value) =>
                            kind === 'document'
                                ? `/docs/${id}`
                                : kind === 'project'
                                  ? `/projects/${(value as { slug?: string }).slug}`
                                  : kind === 'task'
                                    ? `/tasks/${(value as { number?: number }).number}`
                                    : null
                        }
                        linkComponent={Link}
                    >
                        <Story />
                    </ReferencesProvider>
                </RealtimeContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
};

const meta: Meta<typeof ReferenceChip> = {
    component: ReferenceChip,
    decorators: [withReferences],
    title: 'UI/ReferenceChip',
};

export default meta;
type Story = StoryObj<typeof ReferenceChip>;

const chip = (canvasElement: HTMLElement, kind: string, index = 0) =>
    canvasElement.querySelectorAll<HTMLElement>(
        `[data-slot="reference-chip"][data-kind="${kind}"]`,
    )[index];

/** One of each kind: named, linked where it has a page, in one call. */
export const EveryKind: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(chip(canvasElement, 'task')).toHaveTextContent(
                '#12 Write the specs',
            ),
        );
        await expect(chip(canvasElement, 'document')).toHaveTextContent(
            'Specs',
        );
        await expect(
            chip(canvasElement, 'document').querySelector('a'),
        ).toHaveAttribute('href', '/docs/d1');
        await expect(
            chip(canvasElement, 'project').querySelector('a'),
        ).toHaveAttribute('href', '/projects/website');
        await expect(chip(canvasElement, 'member')).toHaveTextContent(
            'Ada Lovelace',
        );
        // A member has no page here: not a link.
        await expect(
            chip(canvasElement, 'member').querySelector('a'),
        ).toBeNull();
        await expect(chip(canvasElement, 'group')).toHaveTextContent(
            'Designers',
        );
        await expect(chip(canvasElement, 'folder')).toHaveTextContent('Design');
        // Everything shown at once: asked in one call.
        await expect(resolve).toHaveBeenCalledTimes(1);
    },
    render: () => (
        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
            <ReferenceChip id="d1" kind="document" />
            <ReferenceChip id="f1" kind="folder" />
            <ReferenceChip id="t1" kind="task" />
            <ReferenceChip id="p1" kind="project" />
            <ReferenceChip id="m1" kind="member" />
            <ReferenceChip id="g1" kind="group" />
        </div>
    ),
};

/** Hidden, gone, removed, in the trash, completed and archived. */
export const States: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(chip(canvasElement, 'document', 1)).toHaveAttribute(
                'data-state',
                'restricted',
            ),
        );
        const restricted = chip(canvasElement, 'document', 1);
        await expect(restricted).toHaveTextContent('Restricted');
        await expect(restricted.querySelector('a')).toBeNull();

        const gone = chip(canvasElement, 'member', 1);
        await expect(gone).toHaveAttribute('data-state', 'deleted');
        // A member no longer known: their data erased.
        await expect(gone).toHaveTextContent('Former member');

        // Left out of the answer: gone too.
        await expect(chip(canvasElement, 'group')).toHaveAttribute(
            'data-state',
            'deleted',
        );

        const removed = chip(canvasElement, 'member');
        await expect(removed).toHaveAttribute('data-state', 'removed');
        await expect(removed).toHaveTextContent('Alan Turing');

        await expect(chip(canvasElement, 'document')).toHaveTextContent(
            'In the trash',
        );
        await expect(chip(canvasElement, 'project')).toHaveTextContent(
            'Archived',
        );
        await expect(chip(canvasElement, 'task')).toHaveTextContent(
            '#3 Kick-off',
        );
    },
    render: () => (
        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
            <ReferenceChip id="d2" kind="document" />
            <ReferenceChip id="d3" kind="document" />
            <ReferenceChip id="m2" kind="member" />
            <ReferenceChip id="m3" kind="member" />
            <ReferenceChip id="g9" kind="group" />
            <ReferenceChip id="p2" kind="project" />
            <ReferenceChip id="t2" kind="task" />
        </div>
    ),
};

/** Back on the window: everything shown is resolved again. */
export const RefreshesOnFocus: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(chip(canvasElement, 'document')).toHaveTextContent('Specs'),
        );
        await expect(resolve).toHaveBeenCalledTimes(1);
        window.dispatchEvent(new Event('focus'));
        await waitFor(() => expect(resolve).toHaveBeenCalledTimes(2));
        await expect(resolve.mock.calls[1][1].references).toEqual([
            { id: 'd1', kind: 'document' },
        ]);
    },
    render: () => <ReferenceChip id="d1" kind="document" />,
};

/** With a remove button: it calls back, the chip stays a link. */
export const Removable: Story = {
    args: { id: 'p1', kind: 'project', onRemove: fn(), removeLabel: 'Unlink' },
    play: async ({ args, canvas }) => {
        await waitFor(() =>
            expect(canvas.getByRole('link')).toHaveTextContent('Website'),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Unlink' }));
        await expect(args.onRemove).toHaveBeenCalled();
    },
};

/** A `reference.changed` frame, for an item of a kind. */
const changedFrame = (kind: string, id: string) =>
    ({
        data: {
            data: { reference: { action: 'changed', id, kind } },
            type: 'reference.changed',
        },
        type: 'document.event',
        workspace: 'w1',
    }) as unknown as IRealtimeFrame;

/**
 * Something shown changed elsewhere: resolved again, alone, once for a
 * burst; what isn't shown here is left alone.
 */
export const RefreshesOnReferenceChanged: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(chip(canvasElement, 'document')).toHaveTextContent('Specs'),
        );
        await expect(resolve).toHaveBeenCalledTimes(1);

        const push = (frame: IRealtimeFrame) =>
            listeners.forEach((l) => l(frame));
        push(changedFrame('page', 'd1'));
        push(changedFrame('page', 'd1'));
        push(changedFrame('task', 'not-shown'));
        await waitFor(() => expect(resolve).toHaveBeenCalledTimes(2));
        await expect(resolve.mock.calls[1][1].references).toEqual([
            { id: 'd1', kind: 'document' },
        ]);
    },
    render: () => (
        <div className={cn('flex', 'gap-2')}>
            <ReferenceChip id="d1" kind="document" />
            <ReferenceChip id="p1" kind="project" />
        </div>
    ),
};

/**
 * Many project changes at once (after a cut) resolve what is shown once;
 * changes missed for good, too.
 */
export const ResolvesOncePerBurst: Story = {
    args: { id: 't1', kind: 'task' },
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(chip(canvasElement, 'task')).toHaveTextContent(
                '#12 Write the specs',
            ),
        );
        resolve.mockClear();
        for (let i = 0; i < 50; i++) {
            for (const listener of listeners) {
                listener({
                    data: { project: 'p1', type: 'task.updated' },
                    type: 'project.event',
                    workspace: 'w1',
                });
            }
        }
        await waitFor(() => expect(resolve).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 400));
        await expect(resolve).toHaveBeenCalledTimes(1);
        reconnect(false);
        await expect(resolve).toHaveBeenCalledTimes(1);
        reconnect(true);
        await waitFor(() => expect(resolve).toHaveBeenCalledTimes(2));
    },
};
