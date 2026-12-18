import * as React from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import {
    POLL_LIMITS,
    pollDefaults,
    pollSchema,
    type PollValues,
    toPollInput,
} from '@busypeople/app/pages/workspace/chats/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { ChatsPostMessageInputPoll } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormDateTimePicker,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';

interface IPollDialogProps {
    /** Longest question, as for any message. */
    maxLength: number;
    onOpenChange: (open: boolean) => void;
    /** Posts the poll; rejects on failure, shown on the form. */
    onSend: (
        question: string,
        poll: ChatsPostMessageInputPoll,
    ) => Promise<void>;
    open: boolean;
}

/**
 * Creates a poll: its question, 2 to 20 different options, single or
 * multiple choice, anonymous or not, and how long it stays open (a
 * duration, or a date and time to choose).
 */
export function PollDialog({
    maxLength,
    onOpenChange,
    onSend,
    open,
}: IPollDialogProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const schema = React.useMemo(
        () =>
            pollSchema(maxLength, {
                duplicate: __('Each option must be different.'),
                past: __('Choose a date and time in the future.'),
            }),
        [__, maxLength],
    );
    const form = useForm<PollValues>({
        defaultValues: pollDefaults,
        resolver: zodResolver(schema),
    });
    const options = useFieldArray({ control: form.control, name: 'options' });
    const count = useWatch({ control: form.control, name: 'options' }).length;
    const closes = useWatch({ control: form.control, name: 'closes' });

    React.useEffect(() => {
        if (open) form.reset(pollDefaults);
    }, [form, open]);

    const onSubmit = async (values: PollValues) => {
        const { poll, question } = toPollInput(values);
        try {
            await onSend(question, poll);
            onOpenChange(false);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/chats:PollDialog').debug(
                'failed to create a poll',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to create the poll.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('max-h-[90dvh]', 'overflow-y-auto')}>
                <DialogHeader>
                    <DialogTitle>{__('New poll')}</DialogTitle>
                    <DialogDescription>
                        {__('Ask a question and let the chat vote.')}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FormRootError />
                    <FormTextarea
                        control={form.control}
                        label={__('Question')}
                        name="question"
                        required
                    />
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        {options.fields.map((field, index) => (
                            <div
                                className={cn('flex', 'gap-2', 'items-end')}
                                key={field.id}
                            >
                                <FormInput
                                    className={cn('flex-1')}
                                    control={form.control}
                                    label={__('Option %d', index + 1)}
                                    name={`options.${index}.text`}
                                    required
                                />
                                {count > POLL_LIMITS.min && (
                                    <Button
                                        aria-label={__(
                                            'Remove option %d',
                                            index + 1,
                                        )}
                                        size="icon"
                                        title={__(
                                            'Remove option %d',
                                            index + 1,
                                        )}
                                        type="button"
                                        variant="ghost"
                                        onClick={() => options.remove(index)}
                                    >
                                        <X />
                                    </Button>
                                )}
                            </div>
                        ))}
                        {count < POLL_LIMITS.max && (
                            <Button
                                className={cn('self-start')}
                                size="sm"
                                type="button"
                                variant="outline"
                                onClick={() => options.append({ text: '' })}
                            >
                                <Plus />
                                {__('Add an option')}
                            </Button>
                        )}
                    </div>
                    <FormSwitch
                        control={form.control}
                        label={__('Several choices allowed')}
                        name="multiple"
                    />
                    <FormSwitch
                        control={form.control}
                        label={__('Anonymous: voters are hidden')}
                        name="anonymous"
                    />
                    <FormSwitch
                        control={form.control}
                        label={__('Those who answer can add options')}
                        name="openOptions"
                    />
                    <FormSelect
                        control={form.control}
                        label={__('Closes')}
                        name="closes"
                        options={[
                            { label: __('Never'), value: 'never' },
                            { label: __('In 1 hour'), value: '1h' },
                            { label: __('In 1 day'), value: '1d' },
                            { label: __('In 3 days'), value: '3d' },
                            { label: __('In 1 week'), value: '1w' },
                            {
                                label: __('Choose a date and time'),
                                value: 'custom',
                            },
                        ]}
                    />
                    {closes === 'custom' && (
                        <FormDateTimePicker
                            control={form.control}
                            disabledDays={{ before: new Date() }}
                            label={__('Closing date and time')}
                            name="closesAt"
                            required
                        />
                    )}
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button type="button" variant="outline">
                                {__('Cancel')}
                            </Button>
                        </DialogClose>
                        <FormSubmit>{__('Create the poll')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
