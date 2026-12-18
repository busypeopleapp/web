import { cn } from '@busypeople/ui/lib/utils';

/** Text with its matches marked, as text nodes (never HTML). */
export function Marked({
    parts,
}: {
    parts: readonly { match: boolean; text: string }[];
}) {
    return parts.map((part, index) =>
        part.match ? (
            <mark
                className={cn(
                    'bg-amber-200/70',
                    'dark:bg-amber-400/30',
                    'dark:text-foreground',
                    'rounded-sm',
                    'text-foreground',
                )}
                key={index}
            >
                {part.text}
            </mark>
        ) : (
            <span key={index}>{part.text}</span>
        ),
    );
}
