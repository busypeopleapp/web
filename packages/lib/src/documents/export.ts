import { attachmentFileName } from '@busypeople/lib/http/attachment';

/** What a page is exported as, and each one's file extension. */
export const EXPORT_EXTENSIONS = {
    docx: 'docx',
    html: 'html',
    markdown: 'md',
    pdf: 'pdf',
} as const;
export type ExportFormat = keyof typeof EXPORT_EXTENSIONS;

/**
 * An export's file name: the server's (Content-Disposition, its UTF-8
 * `filename*` first), else the page's name and the format's extension.
 */
export function exportFileName(
    contentDisposition: null | string | undefined,
    pageName: string,
    format: ExportFormat,
): string {
    const base = pageName.trim().replace(/[\\/:*?"<>|]+/g, ' ') || 'page';
    return attachmentFileName(
        contentDisposition,
        `${base}.${EXPORT_EXTENSIONS[format]}`,
    );
}
