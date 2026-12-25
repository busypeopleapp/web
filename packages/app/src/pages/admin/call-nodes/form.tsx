import type { UseFormReturn } from 'react-hook-form';
import { useWatch } from 'react-hook-form';

import {
    type CallNodeFormValues,
    changesAddress,
} from '@busypeople/app/pages/admin/call-nodes/schema';
import type { CallnodesNodeOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Save } from 'lucide-react';

interface ICallNodeFormProps {
    /** The embedded SFU takes every call: said when adding an SFU. */
    embeddedInUse: boolean;
    form: UseFormReturn<CallNodeFormValues>;
    /** The node to change; none: a new one. */
    node?: CallnodesNodeOutput;
    onSubmit: (values: CallNodeFormValues) => Promise<void>;
}

/** The fields of a node: its type is chosen once, when it's added. */
export function CallNodeForm({
    embeddedInUse,
    form,
    node,
    onSubmit,
}: ICallNodeFormProps) {
    const { __, __p } = useI18N();
    const [kind, turnUrls, url] = useWatch({
        control: form.control,
        name: ['kind', 'turn_urls', 'url'],
    });
    const sfu = kind === 'sfu';
    const moved =
        !!node?.in_use && changesAddress({ turn_urls: turnUrls, url }, node);

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-6', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            <FieldGroup>
                {!node && (
                    <FormSelect
                        control={form.control}
                        description={
                            sfu
                                ? __(
                                      'It receives the sound and video of each person in a call, and sends them to the others.',
                                  )
                                : __(
                                      'It relays the calls of devices whose network blocks a direct connection.',
                                  )
                        }
                        label={__p('call-node', 'Type')}
                        name="kind"
                        options={[
                            { label: __('SFU (media)'), value: 'sfu' },
                            { label: __('TURN (relays)'), value: 'turn' },
                        ]}
                        required
                    />
                )}
                {!node && sfu && embeddedInUse && (
                    <Alert variant="warning">
                        <AlertTitle>
                            {__('This SFU won’t be used yet')}
                        </AlertTitle>
                        <AlertDescription>
                            {__(
                                'The SFU embedded in the server takes every call until SFU_EMBEDDED is turned off.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                <FormInput
                    control={form.control}
                    label={__('Name')}
                    name="name"
                    placeholder={sfu ? 'sfu-1' : 'turn-1'}
                    required
                />
                {sfu ? (
                    <FormInput
                        control={form.control}
                        description={__(
                            'Where browsers connect: it must be reachable from the internet, and allowed by the web app (BUSYPEOPLE_SFU_URL).',
                        )}
                        label={__p('call-node', 'Address')}
                        name="url"
                        placeholder="wss://sfu-1.calls.example.com"
                        required
                    />
                ) : (
                    <FormTextarea
                        control={form.control}
                        description={__(
                            'One a line, 8 at most, of this server only: turn: or turns: addresses.',
                        )}
                        label={__p('call-node', 'Addresses')}
                        name="turn_urls"
                        placeholder={
                            'turn:turn-1.example.com:3478?transport=udp\nturn:turn-1.example.com:3478?transport=tcp'
                        }
                        required
                        rows={3}
                    />
                )}
                {moved && (
                    <Alert variant="warning">
                        <AlertTitle>{__('This node is in use')}</AlertTitle>
                        <AlertDescription>
                            {__(
                                'Those who join get the new address. Keep the previous one leading to the same server until its calls end.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                <FormInput
                    control={form.control}
                    controlClassName={cn('max-w-32')}
                    description={
                        sfu
                            ? __(
                                  'The most devices in its calls: what its bandwidth (about 4 Mbit/s each) and its UDP ports (2 each) allow. Lower it if a TURN server shares the host.',
                              )
                            : __(
                                  'The most relays open at once: what its bandwidth and its UDP ports (1 each) allow.',
                              )
                    }
                    label={
                        sfu
                            ? __('Capacity, in devices')
                            : __('Capacity, in relays')
                    }
                    name="capacity"
                    required
                    type="number"
                />
                <FormInput
                    control={form.control}
                    controlClassName={cn('max-w-sm')}
                    description={__('Where it is, for information.')}
                    label={__p('call-node', 'Region')}
                    name="region"
                />
                {!node && (
                    <FormSwitch
                        control={form.control}
                        description={__(
                            'It gets nothing until you activate it: time to check that it connects.',
                        )}
                        label={__('Add it drained')}
                        name="draining"
                    />
                )}
            </FieldGroup>
            <FormRootError />
            <FormSubmit className={cn('self-start')}>
                <Save className={cn('size-4')} />
                {node
                    ? form.formState.isSubmitting
                        ? __('Saving...')
                        : __('Save')
                    : form.formState.isSubmitting
                      ? __('Creating...')
                      : __('Add the node')}
            </FormSubmit>
        </Form>
    );
}
