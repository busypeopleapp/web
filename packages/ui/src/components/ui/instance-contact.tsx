import { contactParts } from '@busypeople/lib/strings/contact-links';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { LifeBuoy } from 'lucide-react';

interface IInstanceContactProps {
    className?: string;
    /**
     * The contact text; by default, the one the workspace settings give to
     * workspace admins.
     */
    contact?: string;
}

/**
 * How to reach the instance administrators, for workspace admins: the
 * text as they wrote it, line breaks kept, with its email addresses, phone
 * numbers and web addresses as links. Nothing when there is none.
 */
function InstanceContact({ className, contact }: IInstanceContactProps) {
    const { __ } = useI18N();
    const { instanceContact } = useWorkspaceSettings();
    const text = (contact ?? instanceContact)?.trim();
    if (!text) return null;

    return (
        <Alert className={className} data-slot="instance-contact">
            <LifeBuoy />
            <AlertTitle>
                {__('Contact your instance administrators')}
            </AlertTitle>
            <AlertDescription>
                <p
                    className={cn('wrap-break-word', 'whitespace-pre-line')}
                    data-slot="instance-contact-text"
                >
                    {contactParts(text).map((part, i) =>
                        part.kind === 'text' ? (
                            part.text
                        ) : (
                            <a
                                className={cn(
                                    'font-medium',
                                    'hover:no-underline',
                                    'text-foreground',
                                    'underline',
                                    'underline-offset-2',
                                )}
                                data-kind={part.kind}
                                href={part.href}
                                key={`${i}:${part.text}`}
                                rel={
                                    part.kind === 'url'
                                        ? 'noopener noreferrer'
                                        : undefined
                                }
                                target={
                                    part.kind === 'url' ? '_blank' : undefined
                                }
                            >
                                {part.text}
                            </a>
                        ),
                    )}
                </p>
            </AlertDescription>
        </Alert>
    );
}

export { InstanceContact, type IInstanceContactProps };
