import { useState } from 'react';

import type { IStorageEntry } from '@busypeople/app/pages/admin/storages/config-file';
import { toStorageValidateInput } from '@busypeople/app/pages/admin/storages/schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CheckCircle2, FlaskConical } from 'lucide-react';

interface IStorageTestToolProps {
    /** The storages of the file, valid as written. */
    entries: IStorageEntry[];
    /** The file has problems: nothing to test yet. */
    problems: boolean;
}

/**
 * Tests the settings of a storage of the file, as written, before
 * applying: the one picked, as "Test settings" does in the list.
 */
export function StorageTestTool({ entries, problems }: IStorageTestToolProps) {
    const { __ } = useI18N();
    const { storages: api } = useAPI();
    const { getLogger } = useLogger();
    const [picked, setPicked] = useState<null | string>(null);
    const [testing, setTesting] = useState(false);
    // The last test: of which values (a change makes it stale), and how.
    const [result, setResult] = useState<{
        message: null | string;
        tested: string;
    } | null>(null);

    const entry = entries.find((e) => e.key === picked) ?? entries[0];
    const snapshot = entry
        ? `${entry.key}|${JSON.stringify(entry.values)}`
        : '';
    const shown = result?.tested === snapshot ? result : null;
    // The server needs an S3 secret key to test.
    const needsSecret =
        entry?.values.type === 's3' && entry.values.s3.secret_key === '';

    const test = async () => {
        if (!entry) return;
        setTesting(true);
        try {
            await api.storagesValidatePost(
                toStorageValidateInput(entry.values),
            );
            setResult({ message: null, tested: snapshot });
        } catch (err) {
            // Never log the settings: they may hold the S3 secret key.
            getLogger(
                '@busypeople/app/pages/admin/storages/test-tool:test',
            ).debug('storage settings validation failed', {
                storageType: entry.values.type,
                ...describeError(err),
            });
            setResult({
                message: __(
                    'Check the values for typos or invalid credentials, then try again.',
                ),
                tested: snapshot,
            });
        } finally {
            setTesting(false);
        }
    };

    return (
        <section
            className={cn('flex', 'flex-col', 'gap-2')}
            data-slot="storage-test-tool"
        >
            <h2 className={cn('font-semibold')}>{__('Test')}</h2>
            {problems || !entry ? (
                <p className={cn('text-muted-foreground')}>
                    {problems
                        ? __('Fix the problems to test a storage.')
                        : __('No storage to test.')}
                </p>
            ) : (
                <>
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        <Select
                            value={entry.key}
                            onValueChange={(key) => setPicked(key)}
                        >
                            <SelectTrigger
                                aria-label={__('Storage to test')}
                                className={cn('flex-1', 'min-w-40')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {entries.map((e) => (
                                    <SelectItem key={e.key} value={e.key}>
                                        {e.new
                                            ? __(
                                                  '%s (new storage)',
                                                  e.name || '?',
                                              )
                                            : e.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            disabled={testing || needsSecret}
                            type="button"
                            variant="outline"
                            onClick={() => void test()}
                        >
                            <FlaskConical className={cn('size-4')} />
                            {testing ? __('Testing...') : __('Test settings')}
                        </Button>
                    </div>
                    {needsSecret && (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {__(
                                'Type its secret key, or include the secrets, to test it.',
                            )}
                        </p>
                    )}
                    {shown &&
                        (shown.message ? (
                            <Alert variant="destructive">
                                <AlertTitle>
                                    {__('Settings are invalid')}
                                </AlertTitle>
                                <AlertDescription>
                                    {shown.message}
                                </AlertDescription>
                            </Alert>
                        ) : (
                            <Alert>
                                <CheckCircle2 className={cn('size-4')} />
                                <AlertTitle>
                                    {__('Settings are valid')}
                                </AlertTitle>
                            </Alert>
                        ))}
                </>
            )}
        </section>
    );
}
