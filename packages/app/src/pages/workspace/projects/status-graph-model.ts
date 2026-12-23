import type { StatusesrestTaskStatusOutput } from '@busypeople/server/client/api';

import dagre from '@dagrejs/dagre';
import { type Edge, type Node, Position } from '@xyflow/react';

type Status = StatusesrestTaskStatusOutput;

const TODO_NODE_ID = '__todo__';
const ARCHIVED_NODE_ID = '__archived__';

interface IStatusNodeData extends Record<string, unknown> {
    color: string;
    /** Completes the tasks that reach it. */
    completes: boolean;
    name: string;
}

type StatusNode = Node<IStatusNodeData, 'status'>;
type TodoNode = Node<Record<string, never>, 'todo'>;
type ArchivedNode = Node<Record<string, never>, 'archived'>;
type GraphNode = StatusNode | TodoNode | ArchivedNode;

const FALLBACK_COLS = 3;
const FALLBACK_COL_SPACING = 220;
const FALLBACK_ROW_SPACING = 130;
const FALLBACK_STATUS_ORIGIN_X = 280;
const FALLBACK_STATUS_ORIGIN_Y = 60;

function fallbackStatusPosition(index: number): { x: number; y: number } {
    return {
        x:
            FALLBACK_STATUS_ORIGIN_X +
            (index % FALLBACK_COLS) * FALLBACK_COL_SPACING,
        y:
            FALLBACK_STATUS_ORIGIN_Y +
            Math.floor(index / FALLBACK_COLS) * FALLBACK_ROW_SPACING,
    };
}

/**
 * Position used as the dirty-comparison baseline for each status. Uses the
 * server-stored coordinates when present, otherwise the same fallback grid
 * `buildInitialNodes` lays out — so the editor isn't dirty on first paint.
 */
function getOriginalStatusPositions(
    statuses: Status[],
): Map<string, { x: number; y: number }> {
    return new Map(
        statuses.map((s, i) => {
            const fallback = fallbackStatusPosition(i);
            return [
                s.id,
                {
                    x: s.visual_editor_x ?? fallback.x,
                    y: s.visual_editor_y ?? fallback.y,
                },
            ];
        }),
    );
}

function buildInitialNodes(statuses: Status[]): GraphNode[] {
    const numCols = Math.max(1, Math.min(FALLBACK_COLS, statuses.length || 1));
    const numRows = Math.max(1, Math.ceil(statuses.length / FALLBACK_COLS));

    const middleY =
        FALLBACK_STATUS_ORIGIN_Y + ((numRows - 1) * FALLBACK_ROW_SPACING) / 2;

    const todoNode: TodoNode = {
        data: {},
        deletable: false,
        draggable: false,
        handles: [
            {
                id: 'out',
                position: Position.Right,
                type: 'source',
                x: 80,
                y: 18,
            },
        ],
        id: TODO_NODE_ID,
        initialHeight: 36,
        initialWidth: 80,
        position: { x: 0, y: middleY },
        type: 'todo',
    };
    const archivedNode: ArchivedNode = {
        data: {},
        deletable: false,
        draggable: false,
        handles: [
            {
                id: 'in',
                position: Position.Left,
                type: 'target',
                x: 0,
                y: 18,
            },
        ],
        id: ARCHIVED_NODE_ID,
        initialHeight: 36,
        initialWidth: 144,
        position: {
            x: FALLBACK_STATUS_ORIGIN_X + numCols * FALLBACK_COL_SPACING,
            y: middleY,
        },
        type: 'archived',
    };
    const statusNodes: StatusNode[] = statuses.map((s, i) => {
        const fallback = fallbackStatusPosition(i);
        return {
            data: {
                color: s.color ?? '',
                completes: s.completes,
                name: s.name,
            },
            id: s.id,
            position: {
                x: s.visual_editor_x ?? fallback.x,
                y: s.visual_editor_y ?? fallback.y,
            },
            type: 'status',
        };
    });
    return [todoNode, archivedNode, ...statusNodes];
}

const STATUS_NODE_WIDTH = 160;
const STATUS_NODE_HEIGHT = 36;

/**
 * Run dagre on the status nodes (left-to-right) and return new positions.
 * Todo and Archived are included as anchors so dagre understands the
 * source/sink structure, but only status node positions are returned —
 * Todo/Archived are re-derived from the result by the editor's positionedNodes.
 */
function autoLayoutNodes(
    nodes: GraphNode[],
    edges: Edge[],
): Map<string, { x: number; y: number }> {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ nodesep: 40, rankdir: 'LR', ranksep: 80 });

    const statusNodes = nodes.filter(
        (n): n is StatusNode => n.type === 'status',
    );

    g.setNode(TODO_NODE_ID, { height: 36, width: 80 });
    g.setNode(ARCHIVED_NODE_ID, { height: 36, width: 144 });
    for (const n of statusNodes) {
        g.setNode(n.id, {
            height: n.measured?.height ?? STATUS_NODE_HEIGHT,
            width: n.measured?.width ?? STATUS_NODE_WIDTH,
        });
    }

    const outgoing = new Set<string>();
    for (const e of edges) {
        g.setEdge(e.source, e.target);
        if (e.source !== TODO_NODE_ID && e.target !== ARCHIVED_NODE_ID) {
            outgoing.add(e.source);
        }
    }
    // Virtual edges: any status with no outgoing real edge points at archived.
    for (const n of statusNodes) {
        if (!outgoing.has(n.id)) {
            g.setEdge(n.id, ARCHIVED_NODE_ID);
        }
    }

    dagre.layout(g);

    const result = new Map<string, { x: number; y: number }>();
    for (const n of statusNodes) {
        const laid = g.node(n.id);
        if (!laid) continue;
        // dagre returns centers; React Flow expects top-left.
        result.set(n.id, {
            x: Math.round(
                laid.x - (n.measured?.width ?? STATUS_NODE_WIDTH) / 2,
            ),
            y: Math.round(
                laid.y - (n.measured?.height ?? STATUS_NODE_HEIGHT) / 2,
            ),
        });
    }
    return result;
}

function buildInitialEdges(statuses: Status[]): Edge[] {
    const edges: Edge[] = [];
    for (const s of statuses) {
        if (s.from_todo) {
            edges.push({
                id: `${TODO_NODE_ID}->${s.id}`,
                source: TODO_NODE_ID,
                sourceHandle: 'out',
                target: s.id,
            });
        }
        for (const after of s.after_statuses) {
            edges.push({
                id: `${after}->${s.id}`,
                source: after,
                target: s.id,
            });
        }
    }
    return edges;
}

export {
    ARCHIVED_NODE_ID,
    type ArchivedNode,
    autoLayoutNodes,
    buildInitialEdges,
    buildInitialNodes,
    getOriginalStatusPositions,
    type GraphNode,
    type IStatusNodeData,
    type Status,
    type StatusNode,
    TODO_NODE_ID,
    type TodoNode,
};
