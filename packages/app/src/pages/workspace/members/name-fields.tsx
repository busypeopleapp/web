import type { Control, FieldValues, Path } from 'react-hook-form';

import type { MemberNamesValues } from '@busypeople/app/pages/workspace/members/schema';
import { FormInput } from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * A member's five names in the workspace (title, first, middle and last
 * name, nickname), and their position there. First and last name are
 * required.
 */
export function MemberNameFields<T extends FieldValues & MemberNamesValues>({
    control,
    disabled,
}: {
    control: Control<T>;
    /** Read only: shown, not changed. */
    disabled?: boolean;
}) {
    const { __ } = useI18N();
    // What the workspace doesn't use, hidden (its values stay stored).
    const { members: naming } = useWorkspaceSettings();
    const name = (key: keyof MemberNamesValues) => key as Path<T>;
    return (
        <div
            className={cn('gap-3', 'grid', 'grid-cols-1', 'sm:grid-cols-2')}
            data-slot="member-names"
        >
            <FormInput
                control={control}
                controlDisabled={disabled}
                label={__('First name')}
                name={name('first_name')}
                required
            />
            <FormInput
                control={control}
                controlDisabled={disabled}
                label={__('Last name')}
                name={name('last_name')}
                required
            />
            <FormInput
                control={control}
                controlDisabled={disabled}
                label={__('Middle name')}
                name={name('middle_name')}
            />
            {naming.civility && (
                <FormInput
                    control={control}
                    controlDisabled={disabled}
                    label={__('Title')}
                    name={name('title')}
                    placeholder={__('Mr, Ms, Dr…')}
                />
            )}
            {naming.nicknames && (
                <FormInput
                    className={cn('sm:col-span-2')}
                    control={control}
                    controlDisabled={disabled}
                    description={__('Shown instead of their name when set.')}
                    label={__('Nickname')}
                    name={name('nickname')}
                />
            )}
            <FormInput
                className={cn('sm:col-span-2')}
                control={control}
                controlDisabled={disabled}
                description={__(
                    'What they do here, shown under their name: Designer, Head of sales… Optional.',
                )}
                label={__('Position')}
                name={name('position')}
            />
        </div>
    );
}
