import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    decodeSensitive,
    type Setting,
    useSettingBounds,
    useSettingDisplay,
} from '@busypeople/app/pages/admin/settings/display';
import { settingValueError } from '@busypeople/app/pages/admin/settings/schema';
import SettingValue from '@busypeople/app/pages/admin/settings/setting-value';
import { describeError } from '@busypeople/lib/error/describe';
import { isMfaNotSetUpError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import { SettingsSettingOutputTypeEnum } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, RotateCcw, TriangleAlert } from 'lucide-react';
import * as z from 'zod';

interface IInspectorProps {
    /** Its category's title. */
    category?: string;
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** Saved: the setting as the server returned it. */
    onSaved: (setting: Setting) => void;
    setting: Setting;
}

/**
 * One setting, to read and change: where it sits, what it does, its
 * warning, its value (a sensitive one revealed first), then its details.
 */
export function SettingInspector({
    category,
    highlight = '',
    onSaved,
    setting,
}: IInspectorProps) {
    const { __, __p, locale } = useI18N();
    const { settings: api } = useAPI();
    const { getLogger } = useLogger();
    const display = useSettingDisplay();
    // Its bounds or values, checked here before the server does.
    const bounds = useSettingBounds(setting);
    const { messages } = bounds;
    // A sensitive value is hidden until revealed (fetched) to change it.
    const [revealed, setRevealed] = useState(!setting.sensitive);
    // Bumped when the value is replaced (reset, default): the control
    // starts again from it (a duration keeps its own text).
    const [round, setRound] = useState(0);

    const schema = useMemo(
        () =>
            z.object({ value: z.string() }).superRefine((values, ctx) => {
                const message = settingValueError(
                    setting,
                    values.value,
                    messages,
                );
                if (message) {
                    ctx.addIssue({ code: 'custom', message, path: ['value'] });
                }
            }),
        [messages, setting],
    );
    const form = useForm<{ value: string }>({
        defaultValues: { value: setting.sensitive ? '' : setting.value },
        resolver: zodResolver(schema),
    });
    const value = useWatch({ control: form.control, name: 'value' });
    const replace = (next: string, dirty: boolean) => {
        if (dirty) {
            form.setValue('value', next, { shouldDirty: true });
        } else {
            form.reset({ value: next });
        }
        setRound((r) => r + 1);
    };

    const reveal = async () => {
        try {
            const res = await api.settingsKeyGet(setting.key, true);
            replace(decodeSensitive(res.data.value ?? ''), false);
            setRevealed(true);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/settings/inspector:reveal',
            ).debug('failed to reveal a setting', {
                key: setting.key,
                ...describeError(err),
            });
            form.setError('root', {
                message: __('An error occurred while loading the setting.'),
            });
        }
    };

    const onSubmit = async (values: { value: string }) => {
        try {
            const res = await api.settingsKeyPatch(setting.key, values);
            form.reset(values);
            onSaved(res.data as Setting);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/settings/inspector:onSubmit',
            ).debug('failed to save a setting', {
                key: setting.key,
                ...describeError(err),
            });
            // Requiring a second factor of the admins, without one.
            if (isMfaNotSetUpError(err)) {
                form.setError('root', {
                    message: __(
                        'Add a second factor of your own first (Settings, Security), then require one.',
                    ),
                });
                return;
            }
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred while saving the setting.'),
                });
            }
        }
    };

    const dirty = form.formState.isDirty;
    const defaultShown = display(setting, setting.default);

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="setting-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-1.5',
                        'items-center',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {category && <span>{category}</span>}
                    {category && <span aria-hidden>/</span>}
                    <span className={cn('font-mono')}>
                        <Highlight query={highlight} text={setting.key} />
                    </span>
                </div>
                <div
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
                >
                    <h2
                        className={cn(
                            'font-semibold',
                            'text-lg',
                            'tracking-tight',
                        )}
                    >
                        <Highlight query={highlight} text={setting.title} />
                    </h2>
                    {setting.public && (
                        <Badge variant="secondary">{__('Public')}</Badge>
                    )}
                    {setting.sensitive && (
                        <Badge variant="destructive">{__('Sensitive')}</Badge>
                    )}
                </div>
                {setting.description && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        <Highlight
                            query={highlight}
                            text={setting.description}
                        />
                    </p>
                )}
            </div>

            {setting.warning && (
                <Alert variant="warning">
                    <TriangleAlert />
                    <AlertDescription>{setting.warning}</AlertDescription>
                </Alert>
            )}

            <Form
                className={cn('flex', 'flex-col', 'gap-3')}
                form={form}
                onSubmit={onSubmit}
            >
                {revealed ? (
                    <FormField
                        control={form.control}
                        description={bounds.help}
                        label={__('Value')}
                        name="value"
                        // Empty fails but for a boolean (a switch).
                        required={
                            setting.type !==
                                SettingsSettingOutputTypeEnum.Bool &&
                            settingValueError({ type: setting.type }, '') !==
                                undefined
                        }
                    >
                        {({ field }) => (
                            <SettingValue
                                editing
                                key={round}
                                setting={{ ...setting, value: field.value }}
                                onChange={field.onChange}
                            />
                        )}
                    </FormField>
                ) : (
                    <div
                        className={cn(
                            'border',
                            'flex',
                            'gap-3',
                            'items-center',
                            'justify-between',
                            'px-3',
                            'py-2',
                            'rounded-md',
                        )}
                    >
                        <span
                            className={cn(
                                'font-mono',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                        >
                            {setting.value ? '••••••••' : __('Not set')}
                        </span>
                        <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void reveal()}
                        >
                            <Eye className={cn('size-4')} />
                            {__('Reveal to change')}
                        </Button>
                    </div>
                )}
                <FormRootError />
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    <FormSubmit disabled={!dirty}>{__('Save')}</FormSubmit>
                    {dirty && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() =>
                                replace(
                                    form.formState.defaultValues?.value ?? '',
                                    false,
                                )
                            }
                        >
                            {__('Cancel')}
                        </Button>
                    )}
                    {revealed && value !== setting.default && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => replace(setting.default, true)}
                        >
                            <RotateCcw className={cn('size-4')} />
                            {__('Use the default')}
                        </Button>
                    )}
                </div>
            </Form>

            <dl
                className={cn(
                    'border',
                    'gap-x-4',
                    'gap-y-2',
                    'grid',
                    'grid-cols-[auto_minmax(0,1fr)]',
                    'items-center',
                    'px-4',
                    'py-3',
                    'rounded-lg',
                    'text-sm',
                )}
            >
                <dt className={cn('text-muted-foreground')}>{__('Key')}</dt>
                <dd className={cn('flex', 'gap-1', 'items-center', 'min-w-0')}>
                    <span className={cn('break-all', 'font-mono', 'text-xs')}>
                        <Highlight query={highlight} text={setting.key} />
                    </span>
                    <CopyButton
                        iconOnly
                        size="icon-sm"
                        value={setting.key}
                        variant="ghost"
                    />
                </dd>
                <dt className={cn('text-muted-foreground')}>{__('Type')}</dt>
                <dd className={cn('font-mono', 'text-xs')}>{setting.type}</dd>
                <dt className={cn('text-muted-foreground')}>
                    {__p('setting', 'Default')}
                </dt>
                <dd className={cn('break-all', 'font-mono', 'text-xs')}>
                    {defaultShown ?? (
                        <span className={cn('italic', 'text-muted-foreground')}>
                            {__('Empty')}
                        </span>
                    )}
                </dd>
                <dt className={cn('text-muted-foreground')}>
                    {__('Visible to')}
                </dt>
                <dd>
                    {setting.public ? __('Everyone') : __('Instance admins')}
                </dd>
                <dt className={cn('text-muted-foreground')}>{__('Changed')}</dt>
                <dd>
                    {setting.last_edited
                        ? formatDateTimeLocalized(
                              setting.last_edited,
                              locale,
                              DATETIME_FULL,
                          )
                        : __('Never: default value')}
                </dd>
            </dl>
        </div>
    );
}
