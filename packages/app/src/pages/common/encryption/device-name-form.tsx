import { useForm } from 'react-hook-form';

import {
    defaultDeviceName,
    type DeviceNameValues,
    deviceNameSchema,
} from '@busypeople/app/pages/common/encryption/schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IDeviceNameFormProps {
    /** Said on the form when `onSubmit` fails. */
    failure: string;
    /** What happens with the name; throws on failure. */
    onSubmit: (name: string) => Promise<void>;
    /** The submit button's label. */
    submit: string;
}

/**
 * Names this browser before it becomes a device of the user, guessing a
 * name from the browser and the system.
 */
export function DeviceNameForm({
    failure,
    onSubmit,
    submit,
}: IDeviceNameFormProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const form = useForm<DeviceNameValues>({
        defaultValues: { name: defaultDeviceName(navigator.userAgent) },
        resolver: zodResolver(deviceNameSchema),
    });

    const submitted = async (values: DeviceNameValues) => {
        try {
            await onSubmit(values.name);
        } catch (err) {
            getLogger('@busypeople/app/pages/common/encryption:device').warn(
                'could not register this device',
                describeError(err),
            );
            form.setError('root', { message: failure });
        }
    };

    return (
        <Form form={form} onSubmit={submitted}>
            <div className={cn('flex', 'flex-col', 'gap-4')}>
                <FormRootError />
                <FormInput
                    control={form.control}
                    description={__(
                        'Shown in your list of devices, to recognize it.',
                    )}
                    label={__('Name of this device')}
                    name="name"
                    required
                />
                <FormSubmit className={cn('self-start')}>{submit}</FormSubmit>
            </div>
        </Form>
    );
}
