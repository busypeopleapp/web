import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    type IPaletteQuery,
    taskNumberOf,
    taskSearchRequest,
} from '@busypeople/lib/palette/query';
import type {
    ChatsSearchResultOutput,
    DocumentsSearchResultOutput,
    ProjectsFoundTaskOutput,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberErased } from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Waited after the last key before searching. */
const SEARCH_DELAY_MS = 200;
/** Found per kind. */
const FOUND_LIMIT = 5;

/** What the server found for the text typed in the palette. */
export interface IPaletteFound {
    /** Pages (no prefix). */
    documents: DocumentsSearchResultOutput[];
    members: WorkspacesWorkspaceMemberOutput[];
    messages: ChatsSearchResultOutput[];
    /**
     * Tasks, by their title, description or number, the one numbered as
     * typed first.
     */
    tasks: ProjectsFoundTaskOutput[];
}

const NOTHING: IPaletteFound = {
    documents: [],
    members: [],
    messages: [],
    tasks: [],
};

/**
 * Searches the server for the palette's text, once typing stops: pages,
 * tasks and messages (no prefix), tasks (`#`, by their title, description
 * or number), people (`@`). Nothing for actions (`>`), inside a level,
 * below two letters (a number excepted), or without a letter or digit.
 * An answer to older text is dropped.
 */
export function usePaletteSearch(
    query: IPaletteQuery,
    enabled: boolean,
): {
    /** A search failed: what was found is partial. */
    failed: boolean;
    found: IPaletteFound;
    loading: boolean;
} {
    const { chats, documents, projects, workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const { enabled: chatsOn } = useWorkspaceSettings().chats;
    const { getLogger } = useLogger();
    const [state, setState] = useState<{
        failed: boolean;
        found: IPaletteFound;
        key: string;
    }>({ failed: false, found: NOTHING, key: '' });

    const workspaceId = workspace?.id;
    const { mode, text } = query;
    const number = taskNumberOf(text);
    const taskRequest = taskSearchRequest(query);
    const taskQ = taskRequest?.q;
    const taskRange = taskRequest?.range;
    const wanted =
        enabled &&
        !!workspaceId &&
        (mode === 'people' ||
            taskRequest !== null ||
            (mode === 'all' && text.length >= 2));
    const key = wanted ? `${mode}\u0000${text}` : '';

    // A member's data erased: out of the people found, at once.
    useMemberErased((erasedIn, user) => {
        if (erasedIn !== workspaceId) return;
        setState((s) =>
            s.found.members.some((m) => m.user_id === user)
                ? {
                      ...s,
                      found: {
                          ...s.found,
                          members: s.found.members.filter(
                              (m) => m.user_id !== user,
                          ),
                      },
                  }
                : s,
        );
    });

    useEffect(() => {
        if (!key || !workspaceId) return;
        const controller = new AbortController();
        const options = { signal: controller.signal };
        let failed = false;
        const quiet = <T>(what: string, promise: Promise<T>, empty: T) =>
            promise.catch((err: unknown) => {
                if (!controller.signal.aborted) {
                    getLogger(
                        '@busypeople/app/layouts/palette/use-search',
                    ).warn(`failed to search ${what}`, describeError(err));
                    failed = true;
                }
                return empty;
            });
        const timer = window.setTimeout(() => {
            const range = `items=0-${FOUND_LIMIT - 1}`;
            const tasks =
                taskQ && taskRange
                    ? quiet(
                          'tasks',
                          projects
                              .projectsTasksSearchGet(
                                  workspaceId,
                                  taskQ,
                                  taskRange,
                                  undefined,
                                  options,
                              )
                              .then((r) => r.data.list),
                          [],
                      )
                    : Promise.resolve([]);
            // Pages only (no prefix): tasks have their own search.
            const docs =
                mode === 'all' && number === null
                    ? quiet(
                          'documents',
                          documents
                              .documentsSearchGet(
                                  workspaceId,
                                  text,
                                  range,
                                  undefined,
                                  undefined,
                                  undefined,
                                  options,
                              )
                              .then((r) =>
                                  r.data.list.filter(
                                      (d) => d.profile === 'page',
                                  ),
                              ),
                          [],
                      )
                    : Promise.resolve([]);
            const messages =
                mode === 'all' && number === null && chatsOn
                    ? quiet(
                          'messages',
                          chats
                              .chatsSearchGet(
                                  workspaceId,
                                  text,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  0,
                                  FOUND_LIMIT - 1,
                                  options,
                              )
                              .then((r) => r.data.list),
                          [],
                      )
                    : Promise.resolve([]);
            const members =
                mode === 'people'
                    ? quiet(
                          'members',
                          workspaces
                              .workspacesMembersGet(
                                  workspaceId,
                                  range,
                                  text || undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  undefined,
                                  options,
                              )
                              .then((r) => r.data.list),
                          [],
                      )
                    : Promise.resolve([]);
            void Promise.all([tasks, docs, messages, members]).then(
                ([taskList, docList, messageList, memberList]) => {
                    if (controller.signal.aborted) return;
                    setState({
                        failed,
                        found: {
                            documents: docList,
                            members: memberList,
                            messages: messageList,
                            tasks: taskList,
                        },
                        key,
                    });
                },
            );
        }, SEARCH_DELAY_MS);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [
        chats,
        chatsOn,
        documents,
        getLogger,
        key,
        mode,
        number,
        projects,
        taskQ,
        taskRange,
        text,
        workspaceId,
        workspaces,
    ]);

    if (!key) return { failed: false, found: NOTHING, loading: false };
    // The last results stay until the new ones come (no flicker).
    return {
        failed: state.key === key && state.failed,
        found: state.found,
        loading: state.key !== key,
    };
}
