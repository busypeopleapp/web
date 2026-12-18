import type { ReactNode } from 'react';

import { cn } from '@busypeople/ui/lib/utils';

interface IPreferencesSectionProps {
    children: ReactNode;
    description?: ReactNode;
    /** Its anchor, listed in "On this page". */
    id: string;
    title: ReactNode;
}

/** A section of the preferences page: a title, what it's for, its settings. */
export function PreferencesSection({
    children,
    description,
    id,
    title,
}: IPreferencesSectionProps) {
    return (
        <section
            aria-labelledby={`${id}-title`}
            className={cn('flex', 'flex-col', 'gap-4', 'scroll-mt-6')}
            data-slot="preferences-section"
            id={id}
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h2
                    className={cn('font-semibold', 'text-lg', 'tracking-tight')}
                    id={`${id}-title`}
                >
                    {title}
                </h2>
                {description && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {description}
                    </p>
                )}
            </div>
            {children}
        </section>
    );
}

interface IPreferencesItemProps {
    /** Beside the title, at the right (the time there…). */
    aside?: ReactNode;
    children: ReactNode;
    /** None when the control labels itself (a form field). */
    title?: ReactNode;
}

/** One setting of a section, the next ones under a line. */
export function PreferencesItem({
    aside,
    children,
    title,
}: IPreferencesItemProps) {
    return (
        <div
            className={cn(
                'border-t',
                'first:border-t-0',
                'first:pt-0',
                'flex',
                'flex-col',
                'gap-2.5',
                'py-4',
            )}
            data-slot="preferences-item"
        >
            {(title || aside) && (
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-3',
                        'items-baseline',
                        'justify-between',
                    )}
                >
                    <h3 className={cn('font-medium', 'text-sm')}>{title}</h3>
                    {aside}
                </div>
            )}
            {children}
        </div>
    );
}

/** A setting's explanation, under its control. */
export function PreferencesHint({ children }: { children: ReactNode }) {
    return <p className={cn('text-muted-foreground', 'text-sm')}>{children}</p>;
}
