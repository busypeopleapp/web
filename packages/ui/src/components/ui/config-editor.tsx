import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import {
    Form,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Label } from '@busypeople/ui/components/label';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    type IConfigEditorCheck,
    type IConfigEditorFailure,
    type IConfigEditorSecrets,
    RevealError,
} from '@busypeople/ui/lib/config-editor';
import { cn } from '@busypeople/ui/lib/utils';

import { CircleCheck, CircleX, Download, TriangleAlert } from 'lucide-react';

/** Height of a line of the editor, in pixels (its gutter follows it). */
const LINE = 20;

interface IConfigEditorProps<S> {
    /** Reads the file: what it changes, its problems (secrets: known). */
    check: (text: string, secrets: null | S) => IConfigEditorCheck;
    /** The file as the server has it (secrets masked). */
    file: string;
    /** Its name, shown and downloaded as. */
    fileName: string;
    /** How the file works, under the check (what it creates, keeps…). */
    help?: React.ReactNode;
    /** Applies its changes; resolves with the ones that failed. */
    onApply: (
        text: string,
        secrets: null | S,
    ) => Promise<IConfigEditorFailure[]>;
    /** Its secrets, written out on demand (none: no such option). */
    secrets?: IConfigEditorSecrets<S>;
    /**
     * Tools above Apply (testing a part of the file…), given the file as
     * it is, its secrets if known, and whether it has problems.
     */
    tools?: (file: {
        problems: boolean;
        secrets: null | S;
        text: string;
    }) => React.ReactNode;
}

/** Saves a text as a file. */
function download(text: string, name: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
}

/**
 * A configuration as a file to edit at once: changed lines and problems
 * in the gutter, the check and the changes beside it, then applied. Its
 * secrets can be written out (after a warning), in the editor and so in
 * what's copied and downloaded.
 */
export function ConfigEditor<S>({
    check,
    file,
    fileName,
    help,
    onApply,
    secrets: secretsApi,
    tools,
}: IConfigEditorProps<S>) {
    const { __, __n } = useI18N();
    const editor = React.useRef<HTMLTextAreaElement | null>(null);
    const gutter = React.useRef<HTMLDivElement>(null);
    // Changes the last apply couldn't make, and why.
    const [failures, setFailures] = React.useState<IConfigEditorFailure[]>([]);

    const form = useForm<{ text: string }>({ defaultValues: { text: file } });
    const text = useWatch({ control: form.control, name: 'text' });
    const dirty = form.formState.isDirty;
    // Read again from the server: shown, unless being edited.
    React.useEffect(() => {
        if (!dirty) form.reset({ text: file });
    }, [dirty, file, form]);

    // The secrets written out in the editor: read when asked, and only then.
    const [withSecrets, setWithSecrets] = React.useState(false);
    const [secrets, setSecrets] = React.useState<null | S>(null);
    const [secretsError, setSecretsError] = React.useState<null | string>(null);
    const [reading, setReading] = React.useState(false);
    // Shown in the editor or masked again, without making it changed.
    const swap = (next: string) =>
        form.setValue('text', next, { shouldDirty: false });
    const includeSecrets = async (on: boolean) => {
        if (!secretsApi) return;
        setSecretsError(null);
        if (!on) {
            setWithSecrets(false);
            if (secrets) swap(secretsApi.hide(form.getValues('text'), secrets));
            return;
        }
        let known = secrets;
        if (known === null) {
            setReading(true);
            try {
                known = await secretsApi.reveal();
                setSecrets(known);
            } catch (err) {
                setSecretsError(
                    err instanceof RevealError
                        ? err.message
                        : __('The sensitive values could not be read.'),
                );
                return;
            } finally {
                setReading(false);
            }
        }
        setWithSecrets(true);
        swap(secretsApi.show(form.getValues('text'), known));
    };
    // Read again from the server: masked, read again when asked.
    React.useEffect(() => {
        setSecrets(null);
        setWithSecrets(false);
    }, [/* effect dep */ file]);

    const { changes, problems } = React.useMemo(
        () => check(text, secrets),
        [check, secrets, text],
    );
    const lines = text.split('\n').length;
    const changed = new Set(changes.map((c) => c.line));
    const wrong = new Set(problems.map((p) => p.line));

    // Puts the cursor at the start of a line, and scrolls to it.
    const goTo = (line: number) => {
        const area = editor.current;
        if (!area) return;
        const offset = text
            .split('\n')
            .slice(0, line - 1)
            .join('\n').length;
        const at = line > 1 ? offset + 1 : 0;
        area.focus();
        area.setSelectionRange(at, at);
        area.scrollTop = Math.max(0, (line - 4) * LINE);
    };

    const onSubmit = async () => {
        if (problems.length || !changes.length) return;
        const failed = await onApply(text, secrets);
        setFailures(failed);
        if (failed.length) {
            form.setError('root', {
                message: __(
                    '%d of %d changes could not be saved: fix them, then apply again.',
                    failed.length,
                    changes.length,
                ),
            });
        } else {
            // Saved: shown again as the server has it.
            form.reset({ text });
        }
    };

    const field = form.register('text');

    return (
        <Form
            className={cn(
                'flex-1',
                'gap-4',
                'grid',
                'lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]',
                'min-h-0',
            )}
            data-slot="config-editor"
            form={form}
            onSubmit={onSubmit}
        >
            <div
                className={cn(
                    'bg-card',
                    'border',
                    'flex',
                    'flex-col',
                    'font-mono',
                    'lg:min-h-0',
                    'min-h-112',
                    'overflow-hidden',
                    'rounded-xl',
                    'text-xs',
                )}
            >
                {/* The file: its name, to copy or download. */}
                <div
                    className={cn(
                        'bg-muted/40',
                        'border-b',
                        'flex',
                        'flex-wrap',
                        'gap-2',
                        'items-center',
                        'px-3',
                        'py-2',
                    )}
                >
                    <span
                        className={cn(
                            'flex-1',
                            'text-muted-foreground',
                            'truncate',
                        )}
                    >
                        {fileName}
                    </span>
                    {secretsApi && (
                        <Label
                            className={cn(
                                'cursor-pointer',
                                'font-normal',
                                'font-sans',
                                'text-xs',
                            )}
                        >
                            <Checkbox
                                checked={withSecrets}
                                disabled={reading}
                                onCheckedChange={(v) =>
                                    void includeSecrets(v === true)
                                }
                            />
                            {__('Include secrets')}
                        </Label>
                    )}
                    <CopyButton
                        className={cn('font-sans')}
                        size="sm"
                        value={text}
                    />
                    <Button
                        className={cn('font-sans')}
                        disabled={reading}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => download(text, fileName)}
                    >
                        <Download className={cn('size-4')} />
                        {__('Download .%s', fileName.split('.').pop() ?? 'txt')}
                    </Button>
                </div>
                {(withSecrets || secretsError) && (
                    <Alert
                        className={cn(
                            'border-0',
                            'border-b',
                            'font-sans',
                            'rounded-none',
                        )}
                        variant={secretsError ? 'destructive' : 'warning'}
                    >
                        <TriangleAlert />
                        <AlertDescription>
                            {secretsError ??
                                __(
                                    'Copies and downloads now hold the secrets in clear text (passwords, keys). Keep the file safe, and don’t share or commit it.',
                                )}
                        </AlertDescription>
                    </Alert>
                )}
                <div className={cn('flex', 'flex-1', 'min-h-0')}>
                    <div
                        aria-hidden
                        className={cn(
                            'bg-muted/40',
                            'border-r',
                            'overflow-hidden',
                            'py-3',
                            'select-none',
                            'shrink-0',
                            'text-muted-foreground/70',
                            'w-14',
                        )}
                        ref={gutter}
                    >
                        {Array.from({ length: lines }, (_, i) => i + 1).map(
                            (n) => (
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-1.5',
                                        'items-center',
                                        'justify-end',
                                        'pr-2',
                                        'tabular-nums',
                                    )}
                                    data-changed={changed.has(n) || undefined}
                                    data-problem={wrong.has(n) || undefined}
                                    key={n}
                                    style={{ height: LINE }}
                                >
                                    <span
                                        className={cn(
                                            'h-3.5',
                                            'rounded-full',
                                            'w-0.5',

                                            wrong.has(n)
                                                ? 'bg-destructive'
                                                : changed.has(n) &&
                                                      'bg-primary',
                                        )}
                                    />
                                    {n}
                                </div>
                            ),
                        )}
                    </div>
                    <textarea
                        {...field}
                        aria-label={__('Configuration')}
                        autoCapitalize="off"
                        autoComplete="off"
                        className={cn(
                            'bg-transparent',
                            'flex-1',
                            'min-w-0',
                            'outline-none',
                            'overflow-auto',
                            'px-3',
                            'py-3',
                            'resize-none',
                            'whitespace-pre',
                        )}
                        ref={(el) => {
                            field.ref(el);
                            editor.current = el;
                        }}
                        spellCheck={false}
                        style={{ lineHeight: `${LINE}px` }}
                        wrap="off"
                        onScroll={(e) => {
                            if (gutter.current) {
                                gutter.current.scrollTop =
                                    e.currentTarget.scrollTop;
                            }
                        }}
                    />
                </div>
            </div>

            {/* Stays in view while the file scrolls the page. */}
            <aside
                className={cn(
                    'bg-card',
                    'border',
                    'flex',
                    'flex-col',
                    'gap-5',
                    'lg:max-h-[calc(100dvh-2rem)]',
                    'lg:self-start',
                    'lg:sticky',
                    'lg:top-4',
                    'overflow-y-auto',
                    'p-4',
                    'rounded-xl',
                    'text-sm',
                )}
            >
                <section className={cn('flex', 'flex-col', 'gap-2')}>
                    <h2 className={cn('font-semibold')}>{__('Check')}</h2>
                    {problems.length ? (
                        <ul className={cn('flex', 'flex-col', 'gap-1')}>
                            {problems.map((p) => (
                                <li key={`${p.line}:${p.message}`}>
                                    <button
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'hover:bg-accent',
                                            'items-start',
                                            'px-1.5',
                                            'py-1',
                                            'rounded-md',
                                            'text-left',
                                            'w-full',
                                        )}
                                        type="button"
                                        onClick={() => goTo(p.line)}
                                    >
                                        <CircleX
                                            className={cn(
                                                'mt-0.5',
                                                'shrink-0',
                                                'size-4',
                                                'text-destructive',
                                            )}
                                        />
                                        <span>
                                            <span
                                                className={cn(
                                                    'font-mono',
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {__('Line %d', p.line)}
                                            </span>{' '}
                                            {p.message}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'text-muted-foreground',
                            )}
                        >
                            <CircleCheck
                                className={cn('size-4', 'text-emerald-600')}
                            />
                            {__('Every line is valid.')}
                        </p>
                    )}
                </section>

                {help && (
                    <section
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-2',
                            'text-muted-foreground',
                        )}
                        data-slot="config-editor-help"
                    >
                        <h2 className={cn('font-semibold', 'text-foreground')}>
                            {__('How it works')}
                        </h2>
                        {help}
                    </section>
                )}

                <section className={cn('flex', 'flex-col', 'gap-2')}>
                    <h2 className={cn('font-semibold')}>{__('Changes')}</h2>
                    {changes.length ? (
                        <ul className={cn('flex', 'flex-col', 'gap-1')}>
                            {changes.map((c) => {
                                const failure = failures.find(
                                    (f) => f.key === c.key,
                                );
                                return (
                                    <li key={`${c.key}:${c.line}`}>
                                        <button
                                            className={cn(
                                                'flex',
                                                'flex-col',
                                                'hover:bg-accent',
                                                'px-1.5',
                                                'py-1',
                                                'rounded-md',
                                                'text-left',
                                                'w-full',
                                            )}
                                            data-slot="config-editor-change"
                                            type="button"
                                            onClick={() => goTo(c.line)}
                                        >
                                            <span
                                                className={cn(
                                                    'font-mono',
                                                    'text-xs',
                                                )}
                                            >
                                                {c.label}
                                            </span>
                                            <span
                                                className={cn(
                                                    'break-all',
                                                    'font-mono',
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {c.before ?? '""'} →{' '}
                                                {c.value ?? '""'}
                                            </span>
                                            {failure && (
                                                <span
                                                    className={cn(
                                                        'text-destructive',
                                                        'text-xs',
                                                    )}
                                                >
                                                    {failure.message}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className={cn('text-muted-foreground')}>
                            {__('No changes yet.')}
                        </p>
                    )}
                </section>

                {tools?.({ problems: problems.length > 0, secrets, text })}

                <FormRootError />

                <div className={cn('flex', 'flex-wrap', 'gap-2', 'lg:mt-auto')}>
                    <FormSubmit
                        disabled={!changes.length || problems.length > 0}
                    >
                        {changes.length
                            ? __n(
                                  'Apply %d change',
                                  'Apply %d changes',
                                  changes.length,
                                  changes.length,
                              )
                            : __('Apply')}
                    </FormSubmit>
                    {dirty && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                setFailures([]);
                                setWithSecrets(false);
                                form.reset({ text: file });
                            }}
                        >
                            {__('Discard')}
                        </Button>
                    )}
                </div>
            </aside>
        </Form>
    );
}
