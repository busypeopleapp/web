import type { Board } from '@busypeople/app/pages/workspace/projects/boards/permissions';
import {
    boardSprintFields,
    boardSprintFilter,
} from '@busypeople/app/pages/workspace/projects/sprints/rules';
import type {
    ProjectsPatchBoardInput,
    ProjectsPostBoardInput,
} from '@busypeople/server/client/api';
import { zProjectsPostBoardInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** Longest board name the server accepts. */
export const BOARD_NAME_MAX_LENGTH = 128;

const post = zProjectsPostBoardInput.shape;

/**
 * The board form: the API's rules on the create body, with the name trimmed
 * and required, and the sprint filter as the strings the sprint picker uses.
 * `formValuesOf`, `boardPostInput` and `boardPatchInput` convert from and to
 * the API.
 */
export const boardFormSchema = z.object({
    /** Assignee filter, as user ids. */
    assignees: post.assignees.unwrap(),
    includeArchived: post.include_archived.unwrap(),
    /** Show the Completed column. */
    includeCompleted: post.include_completed.unwrap(),
    /** Show the Todo column. */
    includeTodo: post.include_todo.unwrap().unwrap(),
    /**
     * Label filter expression; '' for none. The filter field only gives
     * expressions it can read; the server checks the names.
     */
    labels: post.labels.unwrap(),
    /** Milestone filter, as milestone ids. */
    milestones: post.milestones.unwrap(),
    name: z.string().trim().pipe(post.name.min(1)),
    shared: post.shared.unwrap(),
    /** Sprint filter: sprint numbers, or `current` for the current sprint. */
    sprints: z.array(z.string()),
    /** Active status columns, in display order. */
    statuses: post.statuses.unwrap(),
});

export type BoardFormValues = z.infer<typeof boardFormSchema>;

/** Form values of a new board, or of an existing one. */
export function formValuesOf(board?: Board): BoardFormValues {
    return {
        assignees: board?.assignees ?? [],
        includeArchived: board?.include_archived ?? false,
        includeCompleted: board?.include_completed ?? false,
        includeTodo: board?.include_todo ?? true,
        labels: board?.labels ?? '',
        milestones: board?.milestones ?? [],
        name: board?.name ?? '',
        shared: board?.shared ?? false,
        sprints: board ? boardSprintFilter(board) : [],
        statuses: board?.statuses ?? [],
    };
}

/**
 * Body of `POST /projects/{id}/boards`. `shared` is only sent when true, as
 * only admins may create a shared board.
 */
export function boardPostInput(
    values: BoardFormValues,
): ProjectsPostBoardInput {
    const input: ProjectsPostBoardInput = {
        assignees: values.assignees,
        include_archived: values.includeArchived,
        include_completed: values.includeCompleted,
        include_todo: values.includeTodo,
        milestones: values.milestones,
        name: values.name.trim(),
        statuses: values.statuses,
    };
    if (values.shared) {
        input.shared = true;
    }
    if (values.labels) {
        input.labels = values.labels;
    }
    // Only sent when set: a filter is refused while sprints are off.
    const sprints = boardSprintFields(values.sprints);
    if (sprints.current_sprint) {
        input.current_sprint = true;
    }
    if (sprints.sprints.length) {
        input.sprints = sprints.sprints;
    }
    return input;
}

const sameList = (a: string[], b: string[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Body of `PATCH /projects/{id}/boards/{board_id}`: only the fields that
 * changed, so a user who may only share a board (an admin on someone else's
 * board) or only edit it (an owner who is not admin) sends what they may
 * change. Returns null when nothing changed.
 */
export function boardPatchInput(
    board: Board,
    values: BoardFormValues,
): ProjectsPatchBoardInput | null {
    const input: ProjectsPatchBoardInput = {};
    const name = values.name.trim();
    if (name !== board.name) {
        input.name = name;
    }
    if (values.shared !== board.shared) {
        input.shared = values.shared;
    }
    if (!sameList(values.statuses, board.statuses)) {
        input.statuses = values.statuses;
    }
    if (!sameList(values.assignees, board.assignees)) {
        input.assignees = values.assignees;
    }
    if (values.includeArchived !== board.include_archived) {
        input.include_archived = values.includeArchived;
    }
    if (values.includeCompleted !== board.include_completed) {
        input.include_completed = values.includeCompleted;
    }
    if (values.includeTodo !== board.include_todo) {
        input.include_todo = values.includeTodo;
    }
    if (!sameList(values.milestones, board.milestones)) {
        input.milestones = values.milestones;
    }
    if (values.labels !== board.labels) {
        input.labels = values.labels;
    }
    const sprints = boardSprintFields(values.sprints);
    const boardSprints = boardSprintFields(boardSprintFilter(board));
    if (sprints.current_sprint !== boardSprints.current_sprint) {
        input.current_sprint = sprints.current_sprint;
    }
    if (
        !sameList(sprints.sprints.map(String), boardSprints.sprints.map(String))
    ) {
        input.sprints = sprints.sprints;
    }
    return Object.keys(input).length ? input : null;
}
