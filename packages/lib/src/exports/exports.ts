import type { ExportsExportOutput } from '@busypeople/server/client/api';

/** An export of a member's data from a workspace, as the server lists it. */
export type DataExport = ExportsExportOutput;

/**
 * Where an export is: being built, ready to download (until it expires),
 * or failed (it can be asked again). An unknown status reads as pending.
 */
export type ExportStatus = 'failed' | 'pending' | 'ready';

/** An export's status; an unknown one reads as pending. */
export function exportStatus(e: Pick<DataExport, 'status'>): ExportStatus {
    return e.status === 'ready' || e.status === 'failed' ? e.status : 'pending';
}

/** Whether any export of the list is still being built. */
export function anyPending(list: readonly DataExport[]): boolean {
    return list.some((e) => exportStatus(e) === 'pending');
}

/**
 * The user's own latest export of a workspace in the list (latest first,
 * as the server gives it), if any: not one an instance admin made of
 * someone else's data.
 */
export function latestOwnExport(
    list: readonly DataExport[],
    workspace: string,
    user: string,
): DataExport | undefined {
    return list.find((e) => e.workspace === workspace && e.user === user);
}
