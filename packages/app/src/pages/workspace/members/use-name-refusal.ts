import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';

import { getServiceError } from '@busypeople/lib/error/service.error';
import { refusedNameFields } from '@busypeople/lib/members/naming';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';

/**
 * Handles a civility or nickname the server refused because the workspace
 * stopped using it while the form was open: reads the settings again (the
 * field hides), puts the value back as it was (not sent again), and says
 * why. True when that was the error.
 *
 * `fieldPath` maps the API field to the form's (names in a list…);
 * `onRefused` replaces reading the current workspace's settings again.
 */
export function useNameRefusal() {
    const { __ } = useI18N();
    const { reload } = useWorkspaceSettings();
    return <T extends FieldValues>(
        form: UseFormReturn<T>,
        err: unknown,
        options: {
            fieldPath?: (field: 'nickname' | 'title') => Path<T>;
            onRefused?: () => void;
        } = {},
    ): boolean => {
        const refused = refusedNameFields(getServiceError(err)?.fields);
        if (!refused.length) return false;
        (options.onRefused ?? reload)();
        for (const field of refused) {
            form.resetField(options.fieldPath?.(field) ?? (field as Path<T>));
        }
        form.setError('root', {
            message: __(
                'This workspace no longer uses civilities or nicknames: their fields are hidden now. Save again.',
            ),
        });
        return true;
    };
}
