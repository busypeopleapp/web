import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';

import OpenDocument from '@busypeople/app/pages/workspace/docs/open';
import type {
    DocumentsResolvedDocument,
    DocumentsResolveInput,
} from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

let root: Root;
let container: HTMLElement;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    root.unmount();
    container.remove();
});

/** Opens document `x`, as the server says it; the address it leads to. */
function open(x: DocumentsResolvedDocument, hash = '#block-b1') {
    const ok = (data: unknown) => Promise.resolve({ data, status: 200 });
    const api = {
        ...apiDefault,
        documents: {
            ...apiDefault.documents,
            documentsResolvePost: (_: string, input: DocumentsResolveInput) =>
                ok(
                    input.references[0].kind === 'task'
                        ? { documents: {}, tasks: { k1: { number: 42 } } }
                        : { documents: { x }, tasks: {} },
                ),
        },
        projects: {
            ...apiDefault.projects,
            projectsIdGet: () => ok({ slug: 'website' }),
            projectsIdMilestonesGet: () =>
                ok({ list: [{ description_document: 'x', id: 'm1' }] }),
            projectsIdTasksGet: () =>
                ok({ list: [{ description_document: 'x', number: 42 }] }),
        },
        ready: true,
    } as unknown as IAPIValue;
    const router = createMemoryRouter(
        [
            { element: <OpenDocument />, path: '/docs/:documentId/open' },
            { element: null, path: '*' },
        ],
        { initialEntries: [`/docs/x/open${hash}`] },
    );
    root.render(
        <APIContext.Provider value={api}>
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <RouterProvider router={router} />
            </WorkspaceContext.Provider>
        </APIContext.Provider>,
    );
    return () => {
        const { hash, pathname, search } = router.state.location;
        return pathname + search + hash;
    };
}

describe('Opening a document where it is shown', () => {
    it('opens a page at its block', async () => {
        const at = open({ name: 'Specs', profile: 'page' });
        await expect.poll(at).toBe('/docs/x#block-b1');
    });

    it('opens a comment at its thread, without its block', async () => {
        const at = open({
            comment: { document: 'd1', thread: 't1' },
            profile: 'comment',
        });
        await expect.poll(at).toBe('/docs/d1?thread=t1');
    });

    it('opens the comment of a task in it', async () => {
        const at = open({
            comment: { task: 'k1', thread: 't1' },
            profile: 'comment',
        });
        await expect.poll(at).toBe('/tasks/42?thread=t1');
    });

    it('says when an older server doesn’t tell where it is', async () => {
        open({ profile: 'comment' });
        await expect
            .element(page.getByText(/this comment is on wasn’t found/))
            .toBeVisible();
    });

    it('opens nothing of what can’t be seen', async () => {
        open({ restricted: true });
        await expect
            .element(page.getByText(/no longer have access/))
            .toBeVisible();
    });

    it('opens descriptions, which have no name, in their owner', async () => {
        const task = open({ profile: 'task_description', project: 'p1' });
        await expect.poll(task).toMatch(/website.*42#block-b1$/);
    });

    it('opens a milestone’s', async () => {
        const at = open({ profile: 'milestone_description', project: 'p1' });
        await expect.poll(at).toMatch(/website\/milestones\/m1#block-b1$/);
    });
});
