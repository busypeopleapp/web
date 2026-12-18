import * as React from 'react';

import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, Copy, Download, TriangleAlert } from 'lucide-react';

interface IRecoveryCodesProps {
    className?: string;
    /** The codes, shown once. */
    codes: readonly string[];
}

/**
 * Recovery codes, shown once: each signs the user in once when they lose
 * their second factors. To copy, or download as a text file.
 */
function RecoveryCodes({ className, codes }: IRecoveryCodesProps) {
    const { __ } = useI18N();
    const [copied, setCopied] = React.useState(false);
    const text = codes.join('\n');

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
        } catch {
            // Not allowed here: they can still select or download them.
        }
    };

    const download = () => {
        const url = URL.createObjectURL(
            new Blob([`${text}\n`], { type: 'text/plain' }),
        );
        const link = document.createElement('a');
        link.href = url;
        link.download = 'busypeople-recovery-codes.txt';
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3', className)}
            data-slot="recovery-codes"
        >
            <Alert variant="warning">
                <TriangleAlert />
                <AlertDescription>
                    {__(
                        'Keep these codes somewhere safe, apart from your devices: each one signs you in once if you lose your second factors. They are shown only now.',
                    )}
                </AlertDescription>
            </Alert>
            <ul
                aria-label={__('Recovery codes')}
                className={cn(
                    'bg-muted',
                    'font-mono',
                    'gap-x-6',
                    'gap-y-1',
                    'grid',
                    'grid-cols-2',
                    'p-4',
                    'rounded-md',
                    'select-all',
                    'text-sm',
                )}
            >
                {codes.map((c) => (
                    <li key={c}>{c}</li>
                ))}
            </ul>
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => void copy()}
                >
                    {copied ? <Check /> : <Copy />}
                    {copied ? __('Copied') : __('Copy')}
                </Button>
                <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={download}
                >
                    <Download />
                    {__('Download')}
                </Button>
            </div>
        </div>
    );
}

export { RecoveryCodes, type IRecoveryCodesProps };
