import { useMemo } from 'react';

import {
    type IConfigProblem,
    MASK,
    maskConfig,
    parseConfig,
    revealConfig,
    serializeConfig,
} from '@busypeople/app/pages/admin/settings/config-file';
import {
    decodeSensitive,
    type Setting,
    useSettingDisplay,
} from '@busypeople/app/pages/admin/settings/display';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { formatNanoseconds } from '@busypeople/lib/time/duration';
import { SettingsSettingOutputTypeEnum } from '@busypeople/server/client/api';
import { ConfigEditor } from '@busypeople/ui/components/config-editor';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import type {
    IConfigEditorCheck,
    IConfigEditorFailure,
} from '@busypeople/ui/lib/config-editor';
import { cn } from '@busypeople/ui/lib/utils';

const T = SettingsSettingOutputTypeEnum;

/** The file's name, shown and downloaded as. */
const FILE_NAME = 'busypeople-settings.toml';

type Secrets = Map<string, string>;

interface ICodeViewProps {
    categories: { key: string; title: string }[];
    /** Values changed: read the settings again. */
    onApplied: () => void;
    settings: Setting[];
}

/**
 * The settings as a configuration file to edit at once, applied setting
 * by setting; its sensitive values written out on demand.
 */
export function SettingsCodeView({
    categories,
    onApplied,
    settings,
}: ICodeViewProps) {
    const { __, locale } = useI18N();
    const { settings: api } = useAPI();
    const { getLogger } = useLogger();
    const display = useSettingDisplay();

    const file = useMemo(
        () =>
            serializeConfig(settings, {
                categories,
                comment: (s) =>
                    [
                        s.title,
                        s.type === T.Duration && s.value
                            ? formatNanoseconds(s.value, locale, 'long', 'days')
                            : null,
                        s.default !== ''
                            ? __(
                                  'default: %s',
                                  display(s as Setting, s.default) ?? '',
                              )
                            : null,
                    ]
                        .filter(Boolean)
                        .join(' · '),
                header: [
                    __('BusyPeople instance settings.'),
                    __(
                        'Change the values, then apply. Settings left out stay as they are.',
                    ),
                    __(
                        'Sensitive values show as %s: leave them so to keep them.',
                        MASK,
                    ),
                ],
            }),
        [__, categories, display, locale, settings],
    );

    // Compared with the real secrets once known, so that showing them isn't
    // a change.
    const withSecrets = (secrets: null | Secrets) =>
        secrets
            ? settings.map((s) =>
                  secrets.has(s.key) ? { ...s, value: secrets.get(s.key)! } : s,
              )
            : settings;

    const problemText = (p: IConfigProblem) => {
        switch (p.kind) {
            case 'syntax':
                return __('Not a “key = value” line.');
            case 'unknown':
                return __('No setting is called %s.', p.key ?? '');
            case 'duplicate':
                return __('%s is already set above.', p.key ?? '');
            default:
                return `${p.key ?? ''}: ${p.detail ?? ''}`;
        }
    };

    const check = (
        text: string,
        secrets: null | Secrets,
    ): IConfigEditorCheck => {
        const { changes, problems } = parseConfig(text, withSecrets(secrets));
        return {
            changes: changes.map((c) => {
                const s = settings.find((x) => x.key === c.key)!;
                return {
                    before: display(s),
                    key: c.key,
                    label: c.key,
                    line: c.line,
                    value: display(s, c.value),
                };
            }),
            problems: problems.map((p) => ({
                line: p.line,
                message: problemText(p),
            })),
        };
    };

    const apply = async (
        text: string,
        secrets: null | Secrets,
    ): Promise<IConfigEditorFailure[]> => {
        const { changes } = parseConfig(text, withSecrets(secrets));
        const failed: IConfigEditorFailure[] = [];
        // One request per setting, in the file's order.
        for (const change of changes) {
            try {
                await api.settingsKeyPatch(change.key, { value: change.value });
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/admin/settings/code-view:apply',
                ).debug('failed to save a setting', {
                    key: change.key,
                    ...describeError(err),
                });
                const service = getServiceError(err);
                failed.push({
                    key: change.key,
                    message:
                        (service?.details?.length
                            ? service.details.join(', ')
                            : service?.message) ??
                        __('An error occurred while saving the setting.'),
                });
            }
        }
        onApplied();
        return failed;
    };

    const reveal = async (): Promise<Secrets> => {
        try {
            const read = await Promise.all(
                settings
                    .filter((s) => s.sensitive && s.value)
                    .map(async (s) => {
                        const res = await api.settingsKeyGet(s.key, true);
                        return [
                            s.key,
                            decodeSensitive(res.data.value ?? ''),
                        ] as const;
                    }),
            );
            return new Map(read);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/settings/code-view:reveal',
            ).debug(
                'failed to reveal the sensitive settings',
                describeError(err),
            );
            throw err;
        }
    };

    return (
        <ConfigEditor<Secrets>
            check={check}
            file={file}
            fileName={FILE_NAME}
            help={
                <ul
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-1.5',
                        'list-disc',
                        'pl-4',
                    )}
                >
                    <li>
                        {__(
                            'Each line sets a setting by its key; comments show its title and default.',
                        )}
                    </li>
                    <li>
                        {__(
                            'Settings left out of the file stay as they are. Settings can’t be added or removed.',
                        )}
                    </li>
                    <li>
                        {__(
                            'Sensitive values show as %s: leave them so to keep them, or include the secrets.',
                            MASK,
                        )}
                    </li>
                    <li>
                        {__(
                            'Apply saves each changed setting, for every workspace at once.',
                        )}
                    </li>
                </ul>
            }
            secrets={{ hide: maskConfig, reveal, show: revealConfig }}
            onApply={apply}
        />
    );
}
