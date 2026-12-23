import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useBlocker } from 'react-router';

import { CompletingStatusIcon } from '@busypeople/app/pages/workspace/projects/status-completes';
import {
    ARCHIVED_NODE_ID,
    type ArchivedNode,
    autoLayoutNodes,
    getOriginalStatusPositions,
    type GraphNode,
    type IStatusNodeData,
    type Status,
    type StatusNode,
    TODO_NODE_ID,
    type TodoNode,
} from '@busypeople/app/pages/workspace/projects/status-graph-model';
import { statusGraphIssues } from '@busypeople/app/pages/workspace/projects/status-graph-schema';
import type { IStatusGraphIssue } from '@busypeople/app/pages/workspace/projects/status-graph-schema';
import type { IStatusesApi } from '@busypeople/app/pages/workspace/projects/statuses-api';
import { useTellOpenTasks } from '@busypeople/app/pages/workspace/projects/use-tell-open-tasks';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import { ColorPicker } from '@busypeople/ui/components/color-picker';
import { Field, FieldError, FieldLabel } from '@busypeople/ui/components/field';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { useTheme } from '@busypeople/ui/hooks/theme/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    addEdge,
    Background,
    type Connection,
    Controls,
    type Edge,
    EdgeChangeset,
    Handle,
    MarkerType,
    type Node,
    NodeChangeset,
    type NodeProps,
    Position,
    ReactFlow,
    ReactFlowProvider,
    useNodesStore,
    useReactFlow,
} from '@xyflow/react';
import { GripVertical, LayoutGrid, Save, Trash2 } from 'lucide-react';

const VIRTUAL_NODE_IDS = new Set([TODO_NODE_ID, ARCHIVED_NODE_ID]);
const DRAG_TYPE = 'application/x-busypeople-new-status';
const DELETE_KEYS = ['Backspace', 'Delete'];
const SNAP_GRID: [number, number] = [20, 20];
const SNAP_STORAGE_KEY = 'status-graph.snap-to-grid';
const DEFAULT_EDGE_OPTIONS = {
    markerEnd: { height: 22, type: MarkerType.ArrowClosed, width: 22 },
    style: { strokeWidth: 1.5 },
} as const;

function snapValue(v: number): number {
    return Math.round(v / SNAP_GRID[0]) * SNAP_GRID[0];
}

interface IStatusGraphEditorProps {
    /** Where the statuses are saved: a project's, or a group's. */
    api: IStatusesApi;
    edges: Edge[];
    nodes: GraphNode[];
    onEdgesChange: React.Dispatch<React.SetStateAction<Edge[]>>;
    onNodesChange: React.Dispatch<React.SetStateAction<GraphNode[]>>;
    onSaved: () => void;
    statuses: Status[];
}

function StatusGraphEditor(props: IStatusGraphEditorProps) {
    return (
        <ReactFlowProvider>
            <StatusGraphEditorInner {...props} />
        </ReactFlowProvider>
    );
}

function StatusGraphEditorInner({
    api,
    edges,
    nodes,
    onEdgesChange: setEdges,
    onNodesChange: setNodes,
    onSaved,
    statuses,
}: IStatusGraphEditorProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const tellOpenTasks = useTellOpenTasks();
    const store = useStorage();
    const { theme } = useTheme();
    const { fitView, screenToFlowPosition } = useReactFlow();
    // `useNodesInitialized` is too permissive: it accepts `initialWidth`/
    // `initialHeight` as "ready", but React Flow's fitView filters by
    // `measured.width/height` and silently excludes Todo/Archived (which carry
    // those `initial*` hints). Check measured dimensions directly instead.
    const allNodesMeasured = useNodesStore((s) => {
        if (s.nodeLookup.size === 0) return false;
        for (const [, node] of s.nodeLookup) {
            if (!node.measured.width || !node.measured.height) {
                return false;
            }
        }
        return true;
    });
    const hasFittedRef = useRef(false);

    const tempIdCounterRef = useRef(0);

    const [snapToGrid, setSnapToGridState] = useState<boolean>(
        () => store.get(SNAP_STORAGE_KEY) !== 'false',
    );
    const setSnapToGrid = useCallback(
        (value: boolean) => {
            setSnapToGridState(value);
            store.set(SNAP_STORAGE_KEY, String(value), null);
        },
        [store],
    );

    const nodeTypes = useMemo(
        () => ({
            archived: ArchivedNodeComponent,
            status: StatusNodeComponent,
            todo: TodoNodeComponent,
        }),
        [],
    );

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const onNodesChange = useCallback(
        (changes: NodeChangeset<GraphNode>) => {
            const filtered = new NodeChangeset<GraphNode>(
                changes.toArray().filter((c) => {
                    if (c.type === 'remove' && VIRTUAL_NODE_IDS.has(c.id)) {
                        return false;
                    }
                    return true;
                }),
            );
            setNodes((prev) => filtered.applyTo(prev));
        },
        [setNodes],
    );

    const onEdgesChange = useCallback(
        (changes: EdgeChangeset<Edge>) => {
            setEdges((prev) => changes.applyTo(prev));
        },
        [setEdges],
    );

    const onConnect = useCallback(
        (connection: Connection) => {
            if (!connection.source || !connection.target) {
                return;
            }
            if (connection.source === connection.target) {
                return;
            }
            if (connection.target === TODO_NODE_ID) {
                return;
            }
            if (connection.source === ARCHIVED_NODE_ID) {
                return;
            }
            setEdges((prev) => {
                const exists = prev.some(
                    (e) =>
                        e.source === connection.source &&
                        e.target === connection.target,
                );
                if (exists) {
                    return prev;
                }
                return addEdge(
                    {
                        ...connection,
                        id: `${connection.source}->${connection.target}`,
                    },
                    prev,
                );
            });
        },
        [setEdges],
    );

    const onDragOver = useCallback((event: React.DragEvent) => {
        if (event.dataTransfer.types.includes(DRAG_TYPE)) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
        }
    }, []);

    const onDrop = useCallback(
        (event: React.DragEvent) => {
            if (!event.dataTransfer.types.includes(DRAG_TYPE)) {
                return;
            }
            event.preventDefault();
            const position = screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
            });
            const id = `new-${++tempIdCounterRef.current}`;
            setNodes((prev) => {
                const existingNames = new Set(
                    prev
                        .filter((n): n is StatusNode => n.type === 'status')
                        .map((n) => n.data.name.trim()),
                );
                const name = pickUniqueName(
                    existingNames,
                    // @gettext: name of new nodes in statuses visual editor
                    __('New status'),
                );
                const newNode: StatusNode = {
                    data: { color: '', completes: false, name },
                    id,
                    position,
                    type: 'status',
                };
                return [...prev, newNode];
            });
            setSelectedId(id);
        },
        [screenToFlowPosition, __, setNodes],
    );

    const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
        if (VIRTUAL_NODE_IDS.has(node.id)) {
            setSelectedId(null);
            return;
        }
        setSelectedId(node.id);
    }, []);

    const onPaneClick = useCallback(() => {
        setSelectedId(null);
    }, []);

    const updateSelectedStatus = useCallback(
        (patch: Partial<IStatusNodeData>) => {
            if (!selectedId) {
                return;
            }
            setNodes((prev) =>
                prev.map((n) =>
                    n.id === selectedId && n.type === 'status'
                        ? {
                              ...n,
                              data: { ...n.data, ...patch } as IStatusNodeData,
                          }
                        : n,
                ),
            );
        },
        [selectedId, setNodes],
    );

    const deleteSelected = useCallback(() => {
        if (!selectedId || VIRTUAL_NODE_IDS.has(selectedId)) {
            return;
        }
        setNodes((prev) => prev.filter((n) => n.id !== selectedId));
        setEdges((prev) =>
            prev.filter(
                (e) => e.source !== selectedId && e.target !== selectedId,
            ),
        );
        setSelectedId(null);
    }, [selectedId, setEdges, setNodes]);

    const originalPositions = useMemo(
        () => getOriginalStatusPositions(statuses),
        [statuses],
    );

    const dirty = useMemo(
        () => computeDirty(statuses, nodes, edges, originalPositions),
        [statuses, nodes, edges, originalPositions],
    );

    // React Compiler auto-memoizes; explicit useMemo with `__` in deps fails
    // the `react-hooks/preserve-manual-memoization` rule.
    // Every status checked against the schema; the first error is shown
    // above the graph, the selected status's errors on its fields.
    const issues = statusGraphIssues(
        nodes
            .filter((n): n is StatusNode => n.type === 'status')
            .map((n) => ({
                color: n.data.color,
                id: n.id,
                name: n.data.name,
                reachable: edges.some((e) => e.target === n.id),
            })),
    );
    const validationError: string | null = (() => {
        const first = issues.at(0);
        if (!first) {
            return null;
        }
        switch (first.reason) {
            case 'blank':
                return __('Every status needs a name.');
            case 'duplicate':
                return __('Status names must be unique.');
            case 'unreachable':
                return __(
                    'Every status must be reachable — connect it from Todo or another status.',
                );
            default:
                return first.message;
        }
    })();

    const onAutoLayout = useCallback(() => {
        const positions = autoLayoutNodes(nodes, edges);
        if (positions.size === 0) {
            return;
        }
        setNodes((prev) =>
            prev.map((n) => {
                const pos = positions.get(n.id);
                if (!pos) return n;
                return {
                    ...n,
                    position: snapToGrid
                        ? { x: snapValue(pos.x), y: snapValue(pos.y) }
                        : pos,
                };
            }),
        );
        // Wait one frame so the new positions reach React Flow's store before
        // we fit; otherwise fitView uses the stale positions.
        requestAnimationFrame(() => {
            fitView({ duration: 200, padding: 0.1 });
        });
    }, [nodes, edges, setNodes, snapToGrid, fitView]);

    // `fitView` prop on <ReactFlow> only runs on initial mount; the editor
    // mounts with empty nodes (admin.tsx async-loads statuses), so we re-fit
    // once every node — including Todo and Archived — has actually been
    // measured by the DOM.
    useEffect(() => {
        if (hasFittedRef.current) return;
        if (!allNodesMeasured) return;
        const hasStatus = nodes.some((n) => n.type === 'status');
        if (!hasStatus) return;
        hasFittedRef.current = true;
        fitView({ duration: 0, padding: 0.1 });
    }, [allNodesMeasured, nodes, fitView]);

    // Block browser-level navigation (tab close, refresh, external URL) while
    // there are unsaved changes. Browsers ignore the custom message and show
    // their own generic prompt; setting `returnValue` is what triggers it.
    useEffect(() => {
        if (!dirty) return;
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
        };
    }, [dirty]);

    // Block React Router in-app navigation. The dialog below is wired to the
    // blocker's `blocked` state; the user resolves it via Cancel / Leave.
    const blocker = useBlocker(
        useCallback(
            ({ currentLocation, nextLocation }) =>
                dirty && currentLocation.pathname !== nextLocation.pathname,
            [dirty],
        ),
    );

    const selectedNode = useMemo(
        () =>
            selectedId
                ? nodes.find(
                      (n): n is StatusNode =>
                          n.id === selectedId && n.type === 'status',
                  )
                : undefined,
        [selectedId, nodes],
    );

    const selectedIssues = selectedNode
        ? issues.filter((issue) => issue.id === selectedNode.id)
        : [];

    const positionedNodes = useMemo(() => {
        const statusNodes = nodes.filter(
            (n): n is StatusNode => n.type === 'status',
        );
        if (statusNodes.length === 0) {
            return nodes;
        }
        let minX = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let sumY = 0;
        for (const n of statusNodes) {
            if (n.position.x < minX) {
                minX = n.position.x;
            }
            if (n.position.x > maxX) {
                maxX = n.position.x;
            }
            sumY += n.position.y;
        }
        const avgY = sumY / statusNodes.length;
        const todoX = minX - 220;
        const archivedX = maxX + 220;
        return nodes.map((n) => {
            if (n.id === TODO_NODE_ID) {
                if (n.position.x === todoX && n.position.y === avgY) {
                    return n;
                }
                return { ...n, position: { x: todoX, y: avgY } };
            }
            if (n.id === ARCHIVED_NODE_ID) {
                if (n.position.x === archivedX && n.position.y === avgY) {
                    return n;
                }
                return { ...n, position: { x: archivedX, y: avgY } };
            }
            return n;
        });
    }, [nodes]);

    const renderedEdges = useMemo(() => {
        const virtualEdges: Edge[] = [];
        const statusNodes = nodes.filter(
            (n): n is StatusNode => n.type === 'status',
        );
        const archivedTargets = new Set<string>();
        for (const e of edges) {
            if (e.target === ARCHIVED_NODE_ID) {
                archivedTargets.add(e.source);
            }
        }
        const outgoingSources = new Set(
            edges
                .filter((e) => e.target !== ARCHIVED_NODE_ID)
                .map((e) => e.source),
        );
        for (const n of statusNodes) {
            if (outgoingSources.has(n.id) || archivedTargets.has(n.id)) {
                continue;
            }
            virtualEdges.push({
                deletable: false,
                id: `${n.id}->${ARCHIVED_NODE_ID}`,
                selectable: false,
                source: n.id,
                style: {
                    stroke: 'var(--color-muted-foreground)',
                    strokeDasharray: '4 1',
                    strokeWidth: 1.5,
                },
                target: ARCHIVED_NODE_ID,
                targetHandle: 'in',
            });
        }
        return [...edges, ...virtualEdges];
    }, [edges, nodes]);

    const save = async () => {
        // The button is disabled while validationError is non-null, but guard
        // here too in case state slips between memo recompute and click.
        if (validationError) {
            setError(validationError);
            return;
        }
        setSaving(true);
        setError(null);

        const statusNodes = nodes.filter(
            (n): n is StatusNode => n.type === 'status',
        );

        const tempIdToReal: Record<string, string> = {};
        const originalById = new Map(statuses.map((s) => [s.id, s]));
        const currentIds = new Set(statusNodes.map((n) => n.id));
        const toDelete = statuses
            .filter((s) => !currentIds.has(s.id))
            .map((s) => s.id);
        let updatedCount = 0;

        try {
            for (const node of statusNodes) {
                if (originalById.has(node.id)) {
                    continue;
                }
                const res = await api.create({
                    after_statuses: [],
                    color: node.data.color.trim() || undefined,
                    completes: node.data.completes,
                    from_todo: true,
                    name: node.data.name.trim(),
                    visual_editor_x: Math.round(node.position.x),
                    visual_editor_y: Math.round(node.position.y),
                });
                tempIdToReal[node.id] = res.data.id;
            }

            const resolveId = (id: string) => tempIdToReal[id] ?? id;

            for (const node of statusNodes) {
                const realId = resolveId(node.id);
                const afterStatuses = edges
                    .filter(
                        (e) =>
                            e.target === node.id && e.source !== TODO_NODE_ID,
                    )
                    .map((e) => resolveId(e.source));
                const fromTodo = edges.some(
                    (e) => e.target === node.id && e.source === TODO_NODE_ID,
                );
                const original = originalById.get(node.id);
                const x = Math.round(node.position.x);
                const y = Math.round(node.position.y);
                const originalPos = originalPositions.get(node.id);
                if (
                    original &&
                    original.name === node.data.name.trim() &&
                    (original.color ?? '') === node.data.color.trim() &&
                    original.completes === node.data.completes &&
                    original.from_todo === fromTodo &&
                    sameSet(original.after_statuses, afterStatuses) &&
                    originalPos &&
                    Math.round(originalPos.x) === x &&
                    Math.round(originalPos.y) === y
                ) {
                    continue;
                }
                const res = await api.update(realId, {
                    after_statuses: afterStatuses,
                    color: node.data.color.trim() || null,
                    completes: node.data.completes,
                    from_todo: fromTodo,
                    name: node.data.name.trim(),
                    visual_editor_x: x,
                    visual_editor_y: y,
                });
                tellOpenTasks(res.data);
                updatedCount++;
            }

            for (const id of toDelete) {
                await api.remove(id);
            }

            if (Object.keys(tempIdToReal).length > 0) {
                setNodes((prev) =>
                    prev.map((n) =>
                        n.type === 'status' && tempIdToReal[n.id]
                            ? { ...n, id: tempIdToReal[n.id] }
                            : n,
                    ),
                );
                setEdges((prev) =>
                    prev.map((e) => {
                        const source = resolveId(e.source);
                        const target = resolveId(e.target);
                        if (source === e.source && target === e.target) {
                            return e;
                        }
                        return {
                            ...e,
                            id: `${source}->${target}`,
                            source,
                            target,
                        };
                    }),
                );
            }

            getLogger(
                '@busypeople/app/pages/workspace/projects/status-graph-editor:save',
            ).debug('status graph saved', {
                ...api.owner,
                created: Object.keys(tempIdToReal).length,
                deleted: toDelete.length,
                updated: updatedCount,
            });
            onSaved();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/status-graph-editor:save',
            ).debug('failed to save status graph', {
                ...api.owner,
                conflict: isConflictError(err),
                error: describeError(err),
            });
            if (isConflictError(err)) {
                setError(
                    __(
                        'Conflict while saving — a name is taken or a status is still referenced.',
                    ),
                );
            } else {
                setError(__('Failed to save status graph.'));
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <div className={cn('flex', 'gap-2', 'items-center', 'justify-end')}>
                {(validationError || error) && (
                    <Alert
                        className={cn('mr-auto', 'py-2')}
                        variant="destructive"
                    >
                        <AlertTitle>{__('Error')}</AlertTitle>
                        <AlertDescription>
                            {validationError || error}
                        </AlertDescription>
                    </Alert>
                )}
                <Label
                    className={cn('cursor-pointer', 'gap-2', 'text-sm')}
                    htmlFor="status-graph-snap-to-grid"
                >
                    <Switch
                        checked={snapToGrid}
                        id="status-graph-snap-to-grid"
                        onCheckedChange={setSnapToGrid}
                    />
                    {__('Snap to grid')}
                </Label>
                <Button type="button" variant="outline" onClick={onAutoLayout}>
                    <LayoutGrid className={cn('size-4')} />
                    {__('Auto layout')}
                </Button>
                <Button
                    disabled={saving || !dirty || !!validationError}
                    onClick={save}
                >
                    <Save className={cn('size-4')} />
                    {saving ? __('Saving…') : __('Save')}
                </Button>
            </div>

            <div
                className={cn(
                    'border',
                    'flex',
                    'h-140',
                    'overflow-hidden',
                    'rounded-md',
                    'w-full',
                )}
            >
                <Sidebar
                    issues={selectedIssues}
                    selectedNode={selectedNode}
                    onDelete={deleteSelected}
                    onUpdate={updateSelectedStatus}
                />
                <div
                    className={cn('flex-1', 'min-w-0', 'relative')}
                    onDragOver={onDragOver}
                    onDrop={onDrop}
                >
                    <ReactFlow
                        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
                        deleteKeyCode={DELETE_KEYS}
                        edges={renderedEdges}
                        fitView
                        forceColorMode={theme === 'system' ? undefined : theme}
                        nodes={positionedNodes}
                        nodeTypes={nodeTypes}
                        snapGrid={SNAP_GRID}
                        snapToGrid={snapToGrid}
                        onConnect={onConnect}
                        onEdgesChange={onEdgesChange}
                        onNodeClick={onNodeClick}
                        onNodesChange={onNodesChange}
                        onPaneClick={onPaneClick}
                    >
                        <Background />
                        <Controls />
                    </ReactFlow>
                </div>
            </div>
            <AlertDialog
                open={blocker.state === 'blocked'}
                onOpenChange={(open) => {
                    if (!open && blocker.state === 'blocked') {
                        blocker.reset();
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Leave without saving?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'You have unsaved changes to the status graph. If you leave this page, those changes will be lost.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            onClick={() => {
                                if (blocker.state === 'blocked') {
                                    blocker.reset();
                                }
                            }}
                        >
                            {__('Stay on page')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(
                                'bg-destructive',
                                'hover:bg-destructive/90',
                                'text-white',
                            )}
                            onClick={() => {
                                if (blocker.state === 'blocked') {
                                    blocker.proceed();
                                }
                            }}
                        >
                            {__('Leave')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

interface ISidebarProps {
    /** The errors of the selected status. */
    issues: IStatusGraphIssue[];
    onDelete: () => void;
    onUpdate: (patch: Partial<IStatusNodeData>) => void;
    selectedNode: StatusNode | undefined;
}

function Sidebar({ issues, onDelete, onUpdate, selectedNode }: ISidebarProps) {
    const { __ } = useI18N();
    const nameIssue = issues.find((issue) => issue.field === 'name');
    const nameError =
        nameIssue &&
        (nameIssue.reason === 'duplicate'
            ? __('Another status has the same name.')
            : nameIssue.message);
    const colorError = issues.find((issue) => issue.field === 'color')?.message;
    const onDragStart = (event: React.DragEvent) => {
        event.dataTransfer.setData(DRAG_TYPE, '1');
        event.dataTransfer.effectAllowed = 'move';
    };

    return (
        <aside
            className={cn(
                'bg-muted/30',
                'border-r',
                'flex',
                'flex-col',
                'gap-4',
                'overflow-y-auto',
                'p-3',
                'w-64',
            )}
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <p
                    className={cn(
                        'font-medium',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__('Palette')}
                </p>
                <div
                    className={cn(
                        'bg-background',
                        'border',
                        'cursor-grab',
                        'flex',
                        'gap-2',
                        'items-center',
                        'px-3',
                        'py-2',
                        'rounded-md',
                        'select-none',
                        'shadow-sm',
                        'text-sm',
                    )}
                    draggable
                    onDragStart={onDragStart}
                >
                    <GripVertical
                        className={cn('size-4', 'text-muted-foreground')}
                    />
                    {__('Drag to add status')}
                </div>
            </div>

            <div className={cn('flex', 'flex-col', 'gap-2')}>
                <p
                    className={cn(
                        'font-medium',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__('Selected status')}
                </p>
                {selectedNode ? (
                    <div className={cn('flex', 'flex-col', 'gap-3')}>
                        <Field
                            className={cn('gap-1')}
                            data-invalid={!!nameError}
                        >
                            <FieldLabel htmlFor="graph-status-name">
                                {__('Name')}
                            </FieldLabel>
                            <Input
                                aria-invalid={!!nameError}
                                id="graph-status-name"
                                maxCharacters={64}
                                value={selectedNode.data.name}
                                onChange={(e) =>
                                    onUpdate({ name: e.target.value })
                                }
                            />
                            {nameError && (
                                <FieldError errors={[{ message: nameError }]} />
                            )}
                        </Field>
                        <Field
                            className={cn('gap-1')}
                            data-invalid={!!colorError}
                        >
                            <FieldLabel>{__('Color')}</FieldLabel>
                            <ColorPicker
                                value={selectedNode.data.color}
                                onValueChange={(v) => onUpdate({ color: v })}
                            />
                            {colorError && (
                                <FieldError
                                    errors={[{ message: colorError }]}
                                />
                            )}
                        </Field>
                        <div className={cn('flex', 'flex-col', 'gap-1')}>
                            <div
                                className={cn('flex', 'gap-2', 'items-center')}
                            >
                                <Switch
                                    checked={selectedNode.data.completes}
                                    id="graph-status-completes"
                                    onCheckedChange={(completes) =>
                                        onUpdate({ completes })
                                    }
                                />
                                <Label htmlFor="graph-status-completes">
                                    {__('Completes the task')}
                                </Label>
                            </div>
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__(
                                    'A task moved here is completed, and reopened when it leaves.',
                                )}
                            </p>
                        </div>
                        <Button
                            size="sm"
                            variant="destructive"
                            onClick={onDelete}
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete')}
                        </Button>
                    </div>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-xs')}>
                        {__('Click a status node to edit it.')}
                    </p>
                )}
            </div>

            <div
                className={cn(
                    'border-t',
                    'flex',
                    'flex-col',
                    'gap-2',
                    'pt-3',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                <p>{__('Tips')}</p>
                <ul
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-1',
                        'list-disc',
                        'pl-4',
                    )}
                >
                    <li>{__('Drag a handle to connect statuses.')}</li>
                    <li>
                        {__(
                            'Connect from Todo to allow new tasks to start there.',
                        )}
                    </li>
                    <li>
                        {__(
                            'Statuses with no outgoing link are auto-linked to Archived/Closed.',
                        )}
                    </li>
                    <li>
                        {__('Press Delete or Backspace to remove an edge.')}
                    </li>
                </ul>
            </div>
        </aside>
    );
}

function StatusNodeComponent({ data, selected }: NodeProps<StatusNode>) {
    return (
        <div
            className={cn(
                'bg-background',
                'border',
                'flex',
                'gap-2',
                'items-center',
                'min-w-32',
                'px-3',
                'py-2',
                'rounded-md',
                'shadow-sm',
                'text-sm',

                selected && 'border-primary ring-1 ring-primary',
            )}
            data-slot="status-graph-node"
        >
            <Handle position={Position.Left} type="target" />
            <span
                className={cn('rounded-full', 'shrink-0', 'size-3')}
                style={{
                    backgroundColor:
                        data.color || 'var(--color-muted-foreground)',
                }}
            />
            <span className={cn('truncate')}>
                {data.name || <span className={cn('italic')}>—</span>}
            </span>
            {data.completes && <CompletingStatusIcon />}
            <Handle position={Position.Right} type="source" />
        </div>
    );
}

function TodoNodeComponent({ selected }: NodeProps<TodoNode>) {
    const { __ } = useI18N();
    return (
        <div
            className={cn(
                'bg-muted',
                'border',
                'border-dashed',
                'flex',
                'gap-2',
                'items-center',
                'min-w-32',
                'px-3',
                'py-2',
                'rounded-md',
                'text-muted-foreground',
                'text-sm',

                selected && 'border-primary ring-1 ring-primary',
            )}
            data-slot="status-graph-todo"
        >
            <span className={cn('font-medium')}>{__('Todo')}</span>
            <Handle id="out" position={Position.Right} type="source" />
        </div>
    );
}

function ArchivedNodeComponent({ selected }: NodeProps<ArchivedNode>) {
    const { __ } = useI18N();
    return (
        <div
            className={cn(
                'bg-muted',
                'border',
                'border-dashed',
                'flex',
                'gap-2',
                'items-center',
                'min-w-32',
                'px-3',
                'py-2',
                'rounded-md',
                'text-muted-foreground',
                'text-sm',

                selected && 'border-primary ring-1 ring-primary',
            )}
            data-slot="status-graph-archived"
        >
            <Handle id="in" position={Position.Left} type="target" />
            <span className={cn('font-medium')}>{__('Archived/Closed')}</span>
        </div>
    );
}

function pickUniqueName(existing: Set<string>, base: string): string {
    if (!existing.has(base)) {
        return base;
    }
    let n = 2;
    while (existing.has(`${base} ${n}`)) {
        n += 1;
    }
    return `${base} ${n}`;
}

function sameSet(a: string[], b: string[]): boolean {
    if (a.length !== b.length) {
        return false;
    }
    const sa = new Set(a);
    return b.every((id) => sa.has(id));
}

function computeDirty(
    statuses: Status[],
    nodes: GraphNode[],
    edges: Edge[],
    originalPositions: Map<string, { x: number; y: number }>,
): boolean {
    const statusNodes = nodes.filter(
        (n): n is StatusNode => n.type === 'status',
    );
    const originalById = new Map(statuses.map((s) => [s.id, s]));
    const currentIds = new Set(statusNodes.map((n) => n.id));

    if (statusNodes.some((n) => !originalById.has(n.id))) {
        return true;
    }
    if (statuses.some((s) => !currentIds.has(s.id))) {
        return true;
    }

    for (const node of statusNodes) {
        const original = originalById.get(node.id);
        if (!original) {
            return true;
        }
        if (original.name !== node.data.name.trim()) {
            return true;
        }
        if ((original.color ?? '') !== node.data.color.trim()) {
            return true;
        }
        if (original.completes !== node.data.completes) {
            return true;
        }
        const afterStatuses = edges
            .filter((e) => e.target === node.id && e.source !== TODO_NODE_ID)
            .map((e) => e.source);
        const fromTodo = edges.some(
            (e) => e.target === node.id && e.source === TODO_NODE_ID,
        );
        if (original.from_todo !== fromTodo) {
            return true;
        }
        if (!sameSet(original.after_statuses, afterStatuses)) {
            return true;
        }
        const originalPos = originalPositions.get(node.id);
        if (
            originalPos &&
            (Math.round(originalPos.x) !== Math.round(node.position.x) ||
                Math.round(originalPos.y) !== Math.round(node.position.y))
        ) {
            return true;
        }
    }
    return false;
}

export { StatusGraphEditor };
