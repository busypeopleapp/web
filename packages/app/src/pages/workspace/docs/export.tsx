import { type ComponentType, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    exportSchema,
    type ExportValues,
} from '@busypeople/app/pages/workspace/docs/schema';
import {
    type ExportFormat,
    exportFileName,
} from '@busypeople/lib/documents/export';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isForbiddenError,
    isNoPDFError,
    isPlanLimitError,
    isPlanQuotaError,
    readBlobError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { saveBlob } from '@busypeople/lib/http/attachment';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import {
    Form,
    FormField,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    ChevronDown,
    Download,
    ExternalLink,
    FileCode,
    FileText,
    FileType,
    Hash,
} from 'lucide-react';

/** Formats laid out on paper: they take a paper size. */
const PAPER_FORMATS = new Set<ExportFormat>(['docx', 'pdf']);

/** Formats a browser shows: opened in a new tab instead of downloaded. */
const VIEWABLE = new Set<ExportFormat>(['html', 'markdown', 'pdf']);

/** How long a PDF's or a text's address lives once shown. */
const VIEW_URL_MS = 60_000;

/** A new tab's page: a title, and a short text while it waits. */
function writeTab(tab: Window, title: string, text: string) {
    const doc = tab.document;
    doc.title = title;
    doc.body.replaceChildren();
    doc.body.style.cssText =
        'margin:0;font:14px system-ui,sans-serif;color:#555;display:grid;place-items:center;height:100vh';
    doc.body.textContent = text;
}

/**
 * An export shown in its tab: a PDF or a text by the browser itself; an
 * HTML page in a sandboxed frame (it would run on the app's origin
 * otherwise), its address kept while the tab is open.
 */
function showInTab(
    tab: Window,
    blob: Blob,
    format: ExportFormat,
    title: string,
) {
    const url = URL.createObjectURL(blob);
    if (format !== 'html') {
        tab.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), VIEW_URL_MS);
        return;
    }
    const doc = tab.document;
    doc.title = title;
    doc.body.replaceChildren();
    doc.body.style.cssText = 'margin:0;height:100vh;overflow:hidden';
    const frame = doc.createElement('iframe');
    // No scripts, not the app's origin.
    frame.setAttribute('sandbox', '');
    frame.style.cssText = 'border:0;width:100%;height:100%;display:block';
    frame.title = title;
    frame.src = url;
    doc.body.append(frame);
    const watch = window.setInterval(() => {
        if (!tab.closed) return;
        window.clearInterval(watch);
        URL.revokeObjectURL(url);
    }, 5_000);
}

/**
 * A page exported as a file, downloaded at once: Markdown, HTML, Word or
 * PDF (when the instance makes them), with its comments and a table of
 * contents if wanted, on A4 or Letter paper.
 */
export function ExportDialog({
    documentId,
    name,
    onOpenChange,
}: {
    documentId: string;
    /** The page's name: the file's, when the server gives none. */
    name: string;
    onOpenChange: (open: boolean) => void;
}) {
    const { __, __p, locale } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    // PDF when the instance makes them (its public settings); refused here
    // (turned off since), left out until they say otherwise.
    const { pdfEnabled, refresh } = usePublicSettings();
    const { documents: settings } = useWorkspaceSettings();
    const [refused, setRefused] = useState(false);
    const pdf = pdfEnabled && !refused;
    const form = useForm<ExportValues>({
        defaultValues: {
            comments: false,
            format: pdf ? 'pdf' : 'docx',
            // Letter where it's the usual paper.
            paper: /-(US|CA)$/.test(locale?.luxonCode ?? '') ? 'letter' : 'a4',
            toc: false,
        },
        resolver: zodResolver(exportSchema),
    });
    const format = useWatch({ control: form.control, name: 'format' });

    const formats: {
        format: ExportFormat;
        hint: string;
        icon: ComponentType<{ className?: string }>;
        label: string;
    }[] = [
        {
            format: 'pdf',
            hint: __('To read and print'),
            icon: FileText,
            label: 'PDF',
        },
        {
            format: 'docx',
            hint: __('To edit in Word'),
            icon: FileType,
            label: 'Word',
        },
        {
            format: 'markdown',
            hint: __('Plain text, for other tools'),
            icon: Hash,
            label: 'Markdown',
        },
        {
            format: 'html',
            hint: __('A web page'),
            icon: FileCode,
            label: 'HTML',
        },
    ];
    const shown = formats.filter((f) => pdf || f.format !== 'pdf');

    /** The export, as the server makes it (to download, or to show). */
    const fetchExport = (values: ExportValues, inline: boolean) =>
        api.documentsDocumentIdExportGet(
            workspaceId,
            documentId,
            values.format,
            values.comments || undefined,
            values.toc || undefined,
            PAPER_FORMATS.has(values.format) ? values.paper : undefined,
            inline || undefined,
            { responseType: 'blob' },
        );

    /** Why an export failed, said on the form. */
    const failed = async (err: unknown) => {
        await readBlobError(err);
        getLogger('@busypeople/app/pages/workspace/docs/export').debug(
            'failed to export a page',
            describeError(err),
        );
        if (isNoPDFError(err)) {
            // Not offered again here.
            setRefused(true);
            // The whole app learns it.
            refresh();
            form.setValue('format', 'docx');
            form.setError('root', {
                message: __(
                    'This BusyPeople instance can’t make PDFs: pick another format.',
                ),
            });
        } else if (
            isPlanQuotaError(err) ||
            (err as { response?: { status?: number } } | null)?.response
                ?.status === 413
        ) {
            form.setError('root', {
                message: __(
                    'This export is over the %d MB your workspace’s plan allows: try without comments, or another format.',
                    settings.exportMaxMB,
                ),
            });
        } else if (isPlanLimitError(err)) {
            form.setError('root', {
                message: __('Exports aren’t part of this workspace’s plan.'),
            });
        } else if (isForbiddenError(err)) {
            // The workspace's exports turned off (or the page's access).
            form.setError('root', {
                message: __(
                    'Exports are turned off in this workspace, or you can no longer see this page.',
                ),
            });
        } else if (!setServiceErrors(form, err)) {
            form.setError('root', {
                message: __('The page could not be exported.'),
            });
        }
    };

    const submit = async (values: ExportValues) => {
        try {
            const res = await fetchExport(values, false);
            const disposition = (
                res.headers as Record<string, string | undefined>
            )['content-disposition'];
            saveBlob(
                res.data as unknown as Blob,
                exportFileName(disposition, name, values.format),
            );
            onOpenChange(false);
        } catch (err) {
            await failed(err);
        }
    };

    // Shown in a new tab: opened at once (in the click, so popup blockers
    // let it), waiting while the export is made.
    const [viewing, setViewing] = useState(false);
    const view = () => {
        const tab = window.open('', '_blank');
        if (!tab) {
            form.setError('root', {
                message: __(
                    'The new tab was blocked: allow pop-ups for BusyPeople, or download the file.',
                ),
            });
            return;
        }
        writeTab(tab, name, __('Preparing the export…'));
        void form.handleSubmit(
            async (values) => {
                setViewing(true);
                try {
                    const res = await fetchExport(values, true);
                    showInTab(
                        tab,
                        res.data as unknown as Blob,
                        values.format,
                        name,
                    );
                    onOpenChange(false);
                } catch (err) {
                    tab.close();
                    await failed(err);
                } finally {
                    setViewing(false);
                }
            },
            () => tab.close(),
        )();
    };

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('Export %s', name)}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'The page as it is now, downloaded as a file or opened in a new tab (not Word).',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={submit}
                >
                    <FormRootError />
                    <FormField
                        control={form.control}
                        label={__p('documents-export', 'Format')}
                        name="format"
                    >
                        {({ field }) => (
                            <div
                                aria-label={__p('documents-export', 'Format')}
                                className={cn('gap-2', 'grid', 'grid-cols-2')}
                                role="radiogroup"
                            >
                                {shown.map((f) => {
                                    const picked = field.value === f.format;
                                    const Icon = f.icon;
                                    return (
                                        <button
                                            aria-checked={picked}
                                            className={cn(
                                                'border',
                                                'flex',
                                                'gap-2',
                                                'hover:bg-accent',
                                                'items-start',
                                                'p-3',
                                                'rounded-md',
                                                'text-left',

                                                picked && 'bg-accent',
                                                picked && 'border-primary',
                                            )}
                                            key={f.format}
                                            role="radio"
                                            type="button"
                                            onClick={() =>
                                                field.onChange(f.format)
                                            }
                                        >
                                            <Icon
                                                className={cn(
                                                    'mt-0.5',
                                                    'shrink-0',
                                                    'size-4',
                                                    'text-muted-foreground',
                                                )}
                                            />
                                            <span
                                                className={cn(
                                                    'flex',
                                                    'flex-col',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        'text-sm',
                                                    )}
                                                >
                                                    {f.label}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                    )}
                                                >
                                                    {f.hint}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </FormField>
                    <FormSwitch
                        control={form.control}
                        description={__('At the end, in a Comments section.')}
                        label={__('Include its comments')}
                        name="comments"
                    />
                    <FormSwitch
                        control={form.control}
                        label={__('Start with a table of contents')}
                        name="toc"
                    />
                    {PAPER_FORMATS.has(format) && (
                        <FormSelect
                            control={form.control}
                            label={__p('documents-export', 'Paper')}
                            name="paper"
                            options={[
                                { label: 'A4', value: 'a4' },
                                { label: __('US Letter'), value: 'letter' },
                            ]}
                        />
                    )}
                    {/* Download, or (from its arrow) open in a new tab. */}
                    <div className={cn('flex')}>
                        <FormSubmit
                            className={cn(
                                'flex-1',

                                VIEWABLE.has(format) && 'rounded-r-none',
                            )}
                            disabled={viewing}
                        >
                            <Download />
                            {__p('documents-export', 'Download')}
                        </FormSubmit>
                        {VIEWABLE.has(format) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        aria-label={__('More ways to export')}
                                        className={cn(
                                            'border-l',
                                            'border-primary-foreground/20',
                                            'rounded-l-none',
                                        )}
                                        disabled={viewing}
                                        size="icon"
                                        title={__('More ways to export')}
                                        type="button"
                                    >
                                        <ChevronDown />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={view}>
                                        <ExternalLink />
                                        {__('Open in a new tab')}
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
