import {
    PreferencesHint,
    PreferencesItem,
    PreferencesSection,
} from '@busypeople/app/pages/common/preferences/section';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useHeader from '@busypeople/ui/hooks/header/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import type { Theme } from '@busypeople/ui/hooks/theme/context';
import { useTheme } from '@busypeople/ui/hooks/theme/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A small picture of the app in a theme: a sidebar and a page. */
function ThemeShot({ theme }: { theme: Theme }) {
    const light = cn('bg-zinc-100');
    const dark = cn('bg-zinc-900');
    return (
        <span
            aria-hidden
            className={cn(
                'border',
                'flex',
                'gap-1.5',
                'h-20',
                'overflow-hidden',
                'p-2',
                'relative',
                'rounded-md',
                'w-full',

                theme === 'dark' ? dark : light,
            )}
        >
            {theme === 'system' && (
                <span
                    className={cn(
                        'absolute',
                        'bg-zinc-900',
                        'inset-y-0',
                        'right-0',
                        'w-1/2',
                    )}
                />
            )}
            <span
                className={cn(
                    'bg-zinc-400/40',
                    'relative',
                    'rounded-sm',
                    'w-1/5',
                )}
            />
            <span
                className={cn(
                    'bg-zinc-400/20',
                    'flex-1',
                    'relative',
                    'rounded-sm',
                )}
            />
        </span>
    );
}

/** A small picture of a page with a header, full or slim. */
function HeaderShot({ compact }: { compact: boolean }) {
    return (
        <span
            aria-hidden
            className={cn(
                'bg-muted/40',
                'border',
                'flex',
                'flex-col',
                'gap-1.5',
                'h-20',
                'overflow-hidden',
                'p-2',
                'rounded-md',
                'w-full',
            )}
        >
            <span
                className={cn(
                    'bg-zinc-400/40',
                    'rounded-sm',
                    'shrink-0',

                    compact ? 'h-2' : 'h-7',
                )}
            />
            <span className={cn('bg-zinc-400/20', 'flex-1', 'rounded-sm')} />
        </span>
    );
}

/** The choices shown as pictures: the selected one ringed. */
const SHOT_ITEM = cn(
    'border',
    'data-[state=on]:border-transparent',
    'data-[state=on]:ring-2',
    'data-[state=on]:ring-primary',
    'data-[state=on]:shadow-none',
    'flex-col',
    'gap-2',
    'h-auto',
    'items-start',
    'p-2',
    'rounded-lg',
);

/** The theme and the pages' header, on this device: pictures of each to
 * pick from. */
export function AppearanceSection() {
    const { __, __p } = useI18N();
    const { setTheme, theme } = useTheme();
    const { compact, setCompact } = useHeader();
    const options: { label: string; value: Theme }[] = [
        { label: __p('Theme mode', 'Light'), value: 'light' },
        { label: __p('Theme mode', 'Dark'), value: 'dark' },
        { label: __('Same as the system'), value: 'system' },
    ];

    return (
        <PreferencesSection
            description={__('How BusyPeople looks on this device.')}
            id="appearance"
            title={__('Appearance')}
        >
            <PreferencesItem title={__('Theme')}>
                <ToggleGroup
                    aria-label={__('Theme')}
                    className={cn(
                        'bg-transparent',
                        'gap-3',
                        'grid',
                        'grid-cols-3',
                        'p-0',
                        'w-full',
                    )}
                    type="single"
                    value={theme}
                    onValueChange={(v) => {
                        if (v) setTheme(v as Theme);
                    }}
                >
                    {options.map((option) => (
                        <ToggleGroupItem
                            className={SHOT_ITEM}
                            key={option.value}
                            value={option.value}
                        >
                            <ThemeShot theme={option.value} />
                            <span className={cn('px-0.5')}>{option.label}</span>
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </PreferencesItem>
            <PreferencesItem title={__('Header')}>
                <ToggleGroup
                    aria-label={__('Header')}
                    className={cn(
                        'bg-transparent',
                        'gap-3',
                        'grid',
                        'grid-cols-3',
                        'p-0',
                        'w-full',
                    )}
                    type="single"
                    value={compact ? 'compact' : 'full'}
                    onValueChange={(v) => {
                        if (v) setCompact(v === 'compact');
                    }}
                >
                    <ToggleGroupItem className={SHOT_ITEM} value="full">
                        <HeaderShot compact={false} />
                        <span className={cn('px-0.5')}>
                            {__('Full header')}
                        </span>
                    </ToggleGroupItem>
                    <ToggleGroupItem className={SHOT_ITEM} value="compact">
                        <HeaderShot compact />
                        <span className={cn('px-0.5')}>
                            {__('Compact header')}
                        </span>
                    </ToggleGroupItem>
                </ToggleGroup>
                <PreferencesHint>
                    {__(
                        'The button at the end of a page’s header changes it too.',
                    )}
                </PreferencesHint>
            </PreferencesItem>
        </PreferencesSection>
    );
}
