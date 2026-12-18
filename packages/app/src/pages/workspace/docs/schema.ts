import { ACCESS_LEVELS } from '@busypeople/lib/documents/access';
import {
    IMPORT_MAX_BYTES,
    importFormat,
    utf8Bytes,
} from '@busypeople/lib/documents/import';
import {
    zDocumentsDocumentIdExportGetQuery,
    zDocumentsImportInput,
    zDocumentsPostFolderInput,
    zDocumentsPutDocumentAccessInput,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** A folder's or page's name, as the name dialog edits it. */
export const nameSchema = z
    .object({ name: zDocumentsPostFolderInput.shape.name })
    .superRefine((values, ctx) => {
        // A blank name: reported as missing, the error map translates it.
        if (values.name.trim() === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['name'],
            });
        }
    });
export type NameValues = z.infer<typeof nameSchema>;

/** The name to send: without surrounding spaces. */
export function toName(values: NameValues): string {
    return values.name.trim();
}

/** A new page: its name, and the template it starts from ('': blank). */
export const newPageSchema = nameSchema.and(z.object({ template: z.string() }));
export type NewPageValues = z.infer<typeof newPageSchema>;

/**
 * The import dialog's form: a Markdown or HTML file, or text pasted (and
 * its format), up to 1 MiB; its messages given translated.
 */
export function importSchema(messages: { format: string; size: string }) {
    return z
        .object({
            content: z.string(),
            file: z.instanceof(File).nullable(),
            format: zDocumentsImportInput.shape.format,
            name: zDocumentsImportInput.shape.name.unwrap(),
            source: z.enum(['file', 'paste']),
        })
        .superRefine((values, ctx) => {
            // Missing: reported so, the error map translates it.
            const missing = (path: 'content' | 'file') =>
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: path === 'file' ? 'object' : 'string',
                    input: undefined,
                    path: [path],
                });
            const tooBig = (path: 'content' | 'file') =>
                ctx.addIssue({
                    code: 'custom',
                    message: messages.size,
                    path: [path],
                });
            if (values.source === 'paste') {
                if (!values.content.trim()) missing('content');
                else if (utf8Bytes(values.content) > IMPORT_MAX_BYTES) {
                    tooBig('content');
                }
                return;
            }
            if (!values.file) missing('file');
            else if (!importFormat(values.file)) {
                ctx.addIssue({
                    code: 'custom',
                    message: messages.format,
                    path: ['file'],
                });
            } else if (values.file.size > IMPORT_MAX_BYTES) tooBig('file');
        });
}
/** A page imported from a file or pasted text, and its name (blank: its own). */
export type ImportValues = z.infer<ReturnType<typeof importSchema>>;

/** A page's export: its format, and what goes in it. */
export const exportSchema = zDocumentsDocumentIdExportGetQuery
    .omit({ inline: true })
    .required();
export type ExportValues = z.infer<typeof exportSchema>;

/** Who has access, and whether it is inherited: the Share dialog's form. */
export const accessSchema = zDocumentsPutDocumentAccessInput;
export type AccessValues = z.infer<typeof accessSchema>;

/** The access given to whoever is picked: the Share dialog's add row. */
export const levelSchema = z.object({ level: z.enum(ACCESS_LEVELS) });
export type LevelValues = z.infer<typeof levelSchema>;

/** The root, as a target picked in the folder picker. */
export const ROOT_TARGET = 'root';

/** The folder picked (or the root), to move or link something to. */
export const targetSchema = z
    .object({ target: z.string() })
    .superRefine((values, ctx) => {
        // Nothing picked: reported as missing.
        if (values.target === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['target'],
            });
        }
    });
export type TargetValues = z.infer<typeof targetSchema>;

/** The project picked, to link a page to. */
export const projectSchema = z
    .object({ project: z.string() })
    .superRefine((values, ctx) => {
        if (values.project === '') {
            ctx.addIssue({
                code: 'invalid_type',
                expected: 'string',
                input: undefined,
                path: ['project'],
            });
        }
    });
export type ProjectValues = z.infer<typeof projectSchema>;
