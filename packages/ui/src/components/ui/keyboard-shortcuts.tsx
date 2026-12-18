import { shortcutModifier } from '@busypeople/lib/keyboard/platform';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Kbd } from '@busypeople/ui/components/kbd';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IKeyboardShortcutsProps {
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

interface IShortcut {
    keys: string[];
    label: string;
}

/** The device's modifier: ⌘ on Apple ones, Ctrl elsewhere. */
function modifier(): string {
    return shortcutModifier(
        typeof navigator === 'undefined'
            ? ''
            : navigator.platform || navigator.userAgent,
    );
}

/** One section: its title, then each shortcut and its keys. */
function Section({
    shortcuts,
    title,
}: {
    shortcuts: IShortcut[];
    title: string;
}) {
    return (
        <section className={cn('flex', 'flex-col', 'gap-2')}>
            <h3
                className={cn(
                    'font-semibold',
                    'text-muted-foreground',
                    'text-xs',
                    'uppercase',
                )}
            >
                {title}
            </h3>
            <dl className={cn('flex', 'flex-col', 'gap-1.5')}>
                {shortcuts.map((s) => (
                    <div
                        className={cn(
                            'flex',
                            'gap-3',
                            'items-center',
                            'justify-between',
                            'text-sm',
                        )}
                        key={s.label}
                    >
                        <dt>{s.label}</dt>
                        <dd className={cn('flex', 'gap-1', 'shrink-0')}>
                            {s.keys.map((k) => (
                                <Kbd key={k}>{k}</Kbd>
                            ))}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/**
 * Every keyboard shortcut of the app, by where it works (opened with ?).
 */
function KeyboardShortcuts({ onOpenChange, open }: IKeyboardShortcutsProps) {
    const { __ } = useI18N();
    const mod = modifier();
    const sections: { shortcuts: IShortcut[]; title: string }[] = [
        {
            shortcuts: [
                { keys: [`${mod}K`], label: __('Search or go to') },
                { keys: ['?'], label: __('Keyboard shortcuts') },
                { keys: [`${mod}B`], label: __('Fold the sidebar') },
            ],
            title: __('Anywhere'),
        },
        {
            shortcuts: [
                { keys: ['↑', '↓'], label: __('Move') },
                { keys: ['↵'], label: __('Open') },
                { keys: ['→'], label: __('Look inside') },
                { keys: ['←'], label: __('Go back') },
                { keys: [__('esc')], label: __('Close') },
            ],
            title: __('In the palette'),
        },
        {
            shortcuts: [
                { keys: ['>'], label: __('Actions') },
                { keys: ['#'], label: __('A task by its number') },
                { keys: ['@'], label: __('People') },
            ],
            title: __('Narrow the palette'),
        },
        {
            shortcuts: [
                { keys: [`${mod}↵`], label: __('Send') },
                { keys: [__('esc')], label: __('Cancel') },
            ],
            title: __('Writing a comment'),
        },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-xl')}>
                <DialogHeader>
                    <DialogTitle>{__('Keyboard shortcuts')}</DialogTitle>
                    <DialogDescription>
                        {__('Press ? anywhere to see them again.')}
                    </DialogDescription>
                </DialogHeader>
                <div
                    className={cn(
                        'gap-x-8',
                        'gap-y-5',
                        'grid',
                        'sm:grid-cols-2',
                    )}
                    data-slot="keyboard-shortcuts"
                >
                    {sections.map((s) => (
                        <Section
                            key={s.title}
                            shortcuts={s.shortcuts}
                            title={s.title}
                        />
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}

export { KeyboardShortcuts };
