import { webLinkParts } from '@busypeople/lib/strings/contact-links';
import { cn } from '@busypeople/ui/lib/utils';

interface IPlainTextProps {
    className?: string;
    text: string;
}

/**
 * A text someone wrote, as it is: line breaks kept, its `http(s)`
 * addresses as links opening in a new tab. Never read as HTML or Markdown.
 */
function PlainText({ className, text }: IPlainTextProps) {
    return (
        <p
            className={cn('whitespace-pre-wrap', 'wrap-anywhere', className)}
            data-slot="plain-text"
        >
            {webLinkParts(text).map((part, i) =>
                part.href === null ? (
                    part.text
                ) : (
                    <a
                        className={cn(
                            'focus-visible:outline-none',
                            'focus-visible:ring-2',
                            'focus-visible:ring-ring',
                            'hover:no-underline',
                            'rounded-xs',
                            'text-primary',
                            'underline',
                            'underline-offset-2',
                        )}
                        href={part.href}
                        key={`${i}:${part.text}`}
                        rel="noopener noreferrer"
                        target="_blank"
                    >
                        {part.text}
                    </a>
                ),
            )}
        </p>
    );
}

export { type IPlainTextProps, PlainText };
