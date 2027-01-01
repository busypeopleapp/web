import * as React from 'react';
import { type Resolver, useForm, useWatch } from 'react-hook-form';
import Markdown, { type Components } from 'react-markdown';

import type { ActionStyle, IActionIcon } from '@busypeople/lib/chats/actions';
import {
    type BrokenRule,
    type FormCallout,
    type FormItem,
    type FormText,
    type FormValue,
    type FormValues,
    formText,
    type IForm,
    type IFormGroup,
    type IFormInfo,
    type IFormSubmit,
    isFormButton,
    isFormInput,
} from '@busypeople/lib/chats/forms/read';
import { botFormSchema } from '@busypeople/lib/chats/forms/schema';
import type { IFormSession } from '@busypeople/lib/chats/forms/session';
import {
    sameValues,
    shownForm,
    tidyValues,
} from '@busypeople/lib/chats/forms/values';
import { needsZone, zonedValues } from '@busypeople/lib/chats/forms/zone';
import { DateTime } from '@busypeople/lib/time/types';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { BotButtonLabel } from '@busypeople/ui/components/bot-button-label';
import { BotFormInput } from '@busypeople/ui/components/bot-form-input';
import { Button, type IButtonProps } from '@busypeople/ui/components/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { Form, FormRootError } from '@busypeople/ui/components/form';
import useBrokenRuleText from '@busypeople/ui/hooks/bot-forms/use-broken-rule-text';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    type BotFormFields,
    fieldOf,
    fieldsOf,
    idOf,
} from '@busypeople/ui/lib/bot-form-fields';
import { buttonVariants } from '@busypeople/ui/lib/button';
import { cn } from '@busypeople/ui/lib/utils';

import {
    ChevronDown,
    CircleAlert,
    CircleCheck,
    Info,
    Lightbulb,
    LoaderCircle,
    type LucideIcon,
    TriangleAlert,
} from 'lucide-react';

const VARIANTS: Record<ActionStyle, IButtonProps['variant']> = {
    danger: 'destructive',
    info: 'info',
    primary: 'default',
};

const CALLOUTS: Record<FormCallout, { icon: LucideIcon; look: string }> = {
    danger: {
        icon: CircleAlert,
        look: cn('bg-destructive/10', 'text-destructive'),
    },
    info: { icon: Info, look: cn('bg-muted') },
    success: { icon: CircleCheck, look: cn('bg-success/10', 'text-success') },
    tip: { icon: Lightbulb, look: cn('bg-muted') },
    warning: {
        icon: TriangleAlert,
        look: cn('bg-warning/10', 'text-warning'),
    },
};

/** Light Markdown: anything else shows as its text. */
const ALLOWED = ['a', 'br', 'code', 'em', 'li', 'ol', 'p', 'strong', 'ul'];

const MARKDOWN: Components = {
    // Where it leads is always said, whatever its text.
    a: ({ children, href }) => {
        if (!href || !/^https?:\/\//i.test(href)) return <>{children}</>;
        const says = React.Children.toArray(children).join('');
        return (
            <>
                <a
                    className={cn('underline', 'underline-offset-2')}
                    href={href}
                    rel="noopener noreferrer"
                    target="_blank"
                >
                    {children}
                </a>
                {says !== href && ` (${href})`}
            </>
        );
    },
    code: ({ children }) => (
        <code className={cn('bg-muted', 'px-1', 'rounded-sm')}>{children}</code>
    ),
    ol: ({ children }) => (
        <ol className={cn('list-decimal', 'pl-5')}>{children}</ol>
    ),
    ul: ({ children }) => (
        <ul className={cn('list-disc', 'pl-5')}>{children}</ul>
    ),
};

function InfoItem({ item }: { item: IFormInfo }) {
    const { locale } = useI18N();
    const callout = item.callout && CALLOUTS[item.callout];
    return (
        <div
            className={cn(
                'flex',
                'gap-3',
                'text-sm',
                callout && ['px-4', 'py-3', 'rounded-lg', callout.look],
            )}
            data-callout={item.callout}
            data-slot="bot-form-info"
        >
            {callout && (
                <callout.icon
                    aria-hidden
                    className={cn('mt-0.5', 'shrink-0', 'size-4')}
                />
            )}
            <div
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'min-w-0',
                    'wrap-anywhere',
                )}
            >
                <Markdown
                    allowedElements={ALLOWED}
                    components={MARKDOWN}
                    unwrapDisallowed
                >
                    {formText(item.text, locale?.code)}
                </Markdown>
            </div>
        </div>
    );
}

/** A group: its title and items, closed at first when it says so. */
function Group({
    children,
    group,
    hasError,
}: React.PropsWithChildren<{
    group: IFormGroup;
    /** One of its inputs has an error: it opens. */
    hasError: boolean;
}>) {
    const { locale } = useI18N();
    const titleId = React.useId();
    const [open, setOpen] = React.useState(!group.collapsed);
    if (hasError && !open) setOpen(true);
    const title = group.title && formText(group.title, locale?.code);
    const description = group.description && (
        <p className={cn('text-muted-foreground', 'text-sm')}>
            {formText(group.description, locale?.code)}
        </p>
    );
    const look = cn('flex', 'flex-col', 'gap-4', 'min-w-0');
    if (!group.collapsed) {
        return (
            <div
                aria-labelledby={title ? titleId : undefined}
                className={look}
                role={title ? 'group' : undefined}
            >
                {(title || description) && (
                    <div className={cn('flex', 'flex-col', 'gap-1')}>
                        {title && (
                            <h3
                                className={cn('font-medium', 'text-sm')}
                                id={titleId}
                            >
                                {title}
                            </h3>
                        )}
                        {description}
                    </div>
                )}
                {children}
            </div>
        );
    }
    return (
        <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger
                className={cn(
                    '[&[data-state=open]>svg]:rotate-180',
                    'cursor-pointer',
                    'flex',
                    'focus-visible:ring-2',
                    'focus-visible:ring-ring',
                    'font-medium',
                    'gap-2',
                    'items-center',
                    'justify-between',
                    'outline-none',
                    'rounded-sm',
                    'text-left',
                    'text-sm',
                    'w-full',
                )}
                type="button"
            >
                {title}
                <ChevronDown
                    aria-hidden
                    className={cn('shrink-0', 'size-4', 'transition-transform')}
                />
            </CollapsibleTrigger>
            <CollapsibleContent className={cn('-mx-1', 'px-1')}>
                <div className={cn(look, 'pb-1', 'pt-3')}>
                    {description}
                    {children}
                </div>
            </CollapsibleContent>
        </Collapsible>
    );
}

interface IBotFormStepProps {
    form: IForm;
    /** The bot's name. */
    name: string;
    onCancel: () => void;
    onSubmit: (
        button: IFormSubmit,
        values: Record<string, FormValue>,
    ) => Promise<IFormSent>;
    /** Whether something was typed that the server doesn't have. */
    onTyped: (typed: boolean) => void;
    /** The form ended: what was typed can only be read. */
    over: boolean;
    /** The button pressed last. */
    pressed: IFormSubmit | null;
    session: IFormSession;
    /** The integration works, or the form is on its way. */
    waiting: boolean;
}

/** What came of a submission. */
interface IFormSent {
    /** The rules the server says are broken, by input. */
    broken: null | Record<string, string[]>;
    /** The server has the values. */
    taken: boolean;
}

/** What a button asks before sending. */
interface IQuestion {
    button: IFormSubmit;
    text: FormText;
}

/** One step of a bot's form: its inputs, and its buttons. */
function BotFormStep({
    form,
    name,
    onCancel,
    onSubmit,
    onTyped,
    over,
    pressed,
    session,
    waiting,
}: IBotFormStepProps) {
    const { __, locale } = useI18N();
    const ruleText = useBrokenRuleText();
    const container = React.useRef<HTMLDivElement>(null);
    const [question, setQuestion] = React.useState<IQuestion | null>(null);
    const { id, start, zone } = session;
    const tidy = (given: FormValues) => {
        const values = tidyValues(form, given);
        return zone ? zonedValues(form, values, zone) : values;
    };
    const valuesOf = (typed: BotFormFields): FormValues =>
        tidy(
            Object.fromEntries(
                Object.entries(typed).flatMap(([field, value]) =>
                    value === undefined || value === null
                        ? []
                        : [[idOf(field), value]],
                ),
            ),
        );
    // Drawn at once, but not sent before it can be checked.
    const early = !zone && needsZone(form);

    // The schema follows the button pressed: some send without checking.
    const strict = React.useRef(true);
    const resolver: Resolver<BotFormFields> = (typed) => {
        const { data, error } = botFormSchema(form, {
            now: DateTime.now().setZone(zone ?? 'utc'),
            text: (input, rule) => ruleText(input, rule, zone),
            validate: strict.current,
        }).safeParse(valuesOf(typed));
        return error
            ? {
                  errors: Object.fromEntries(
                      error.issues.map((issue) => [
                          fieldOf(String(issue.path[0])),
                          { message: issue.message, type: 'custom' },
                      ]),
                  ),
                  values: {},
              }
            : { errors: {}, values: fieldsOf(data) };
    };
    const fields = useForm<BotFormFields>({
        defaultValues: fieldsOf(start),
        resolver,
        shouldFocusError: false,
    });
    const { clearErrors, control, formState, getValues, reset, setError } =
        fields;
    const { errors, isSubmitted } = formState;
    const values = valuesOf(useWatch({ control }) as BotFormFields);
    const { groups, inputs } = shownForm(form, values);

    // Focus goes to the first input to correct, once its error is shown
    // (its group may just have opened).
    const [toCorrect, setToCorrect] = React.useState(0);
    React.useEffect(() => {
        if (!toCorrect) return;
        container.current
            ?.querySelector<HTMLElement>(
                '[data-slot="field"][data-invalid="true"] :is(input, textarea, button):not(:disabled, [tabindex="-1"], [aria-hidden="true"])',
            )
            ?.focus();
    }, [toCorrect]);

    // The rules only the server checks, or tells otherwise.
    const showRefused = (broken: Record<string, string[]>) => {
        let seen = false;
        for (const [id, rules] of Object.entries(broken)) {
            const input = inputs.get(id)?.input;
            if (!input || input.readonly || !rules.length) continue;
            seen = true;
            setError(fieldOf(id), {
                message: ruleText(input, rules[0] as BrokenRule, zone),
                type: rules[0],
            });
        }
        // Nothing the user can correct.
        if (!seen) {
            setError('root', {
                message: __('%s can’t take these values.', name),
            });
        }
        setToCorrect((n) => n + 1);
    };

    // What the integration says of the inputs, once for each answer.
    const { answer, errors: said } = session;
    const [heard, setHeard] = React.useState(-1);
    React.useEffect(() => {
        if (heard === answer) return;
        setHeard(answer);
        const found = Object.entries(said);
        if (!found.length) return;
        for (const [id, text] of found) {
            setError(fieldOf(id), {
                message: formText(text, locale?.code),
                type: 'integration',
            });
        }
        setToCorrect((n) => n + 1);
    }, [answer, heard, locale, said, setError]);

    const typed = () => valuesOf(getValues());
    // What the server has, or gave: the rest is lost with the window.
    const saved = React.useRef(start);
    const isTyped = () => !sameValues(typed(), tidy(saved.current));

    // The form was open already, with values submitted before.
    const opened = React.useRef(id);
    React.useEffect(() => {
        if (id === opened.current) return;
        opened.current = id;
        if (isTyped()) return;
        saved.current = start;
        reset(fieldsOf(start));
    });

    const onChanged = (id: string) => {
        onTyped(isTyped());
        // What the integration said is over once it is corrected; after a
        // submission, the schema checks each change.
        if (!isSubmitted) clearErrors(fieldOf(id));
    };

    const press = (button: IFormSubmit, confirmed = false) => {
        if (waiting || over || early) return;
        strict.current = button.validate;
        void fields.handleSubmit(
            async (sent) => {
                if (button.confirm && !confirmed) {
                    setQuestion({ button, text: button.confirm });
                    return;
                }
                const values = typed();
                const { broken, taken } = await onSubmit(
                    button,
                    Object.fromEntries(
                        Object.entries(sent).map(([field, value]) => [
                            idOf(field),
                            value as FormValue,
                        ]),
                    ),
                );
                if (taken) {
                    saved.current = values;
                    onTyped(isTyped());
                }
                if (broken) showRefused(broken);
            },
            () => setToCorrect((n) => n + 1),
        )();
    };

    const items = groups.flatMap((group) => group.items);
    const first = items.find(
        (item): item is IFormSubmit =>
            item.type === 'submit' && item.style === 'primary',
    );
    const cancelOf = (icon?: IActionIcon) => (
        <Button key="cancel" type="button" variant="ghost" onClick={onCancel}>
            <BotButtonLabel icon={icon}>{__('Cancel')}</BotButtonLabel>
        </Button>
    );
    // A form without this button gets one, in its last row of buttons.
    const lacksCancel = !items.some((item) => item.type === 'cancel');
    const rows = groups.filter((group) => group.items.every(isFormButton));
    const lastRow = rows.at(-1);

    const buttonOf = (item: IFormSubmit) => (
        <Button
            aria-disabled={waiting || early || undefined}
            className={cn(
                'h-auto',
                'max-w-full',
                'min-h-9',
                'whitespace-normal',
                'wrap-anywhere',

                (waiting || early) && ['cursor-default', 'opacity-50'],
            )}
            key={item.id}
            type="button"
            variant={item.style ? VARIANTS[item.style] : 'outline'}
            onClick={() => press(item)}
        >
            <BotButtonLabel icon={item.icon}>
                {formText(item.label, locale?.code)}
            </BotButtonLabel>
        </Button>
    );

    const itemOf = (item: FormItem, index: number) => {
        if (item.type === 'info') return <InfoItem item={item} key={index} />;
        if (item.type === 'cancel') return cancelOf(item.icon);
        if (item.type === 'submit') return over ? null : buttonOf(item);
        return (
            <BotFormInput
                control={control}
                input={item}
                key={item.id}
                locked={over || waiting}
                zone={zone}
                onChanged={() => onChanged(item.id)}
            />
        );
    };

    const waitingText =
        pressed?.waiting && formText(pressed.waiting, locale?.code);

    // Enter alone sends nothing: there may be several buttons.
    const onKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
        if (
            e.key === 'Enter' &&
            (e.ctrlKey || e.metaKey) &&
            !e.nativeEvent.isComposing &&
            // Not from a list or a question opened from the form.
            e.currentTarget.contains(e.target as Node) &&
            first
        ) {
            e.preventDefault();
            press(first);
        }
    };

    return (
        <Form
            aria-busy={waiting || undefined}
            className={cn('flex', 'flex-col', 'gap-5', 'min-w-0')}
            data-slot="bot-form-step"
            form={fields}
            onKeyDown={onKeyDown}
            onSubmit={() => undefined}
        >
            <div className={cn('contents')} ref={container}>
                <FormRootError />
                {groups.map((shown) => {
                    const { group, index } = shown;
                    if (rows.includes(shown)) {
                        return (
                            <div
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'gap-2',
                                    'justify-end',
                                )}
                                key={index}
                            >
                                {shown.items.map(itemOf)}
                                {lacksCancel && shown === lastRow && cancelOf()}
                            </div>
                        );
                    }
                    return (
                        <Group
                            group={group}
                            hasError={shown.items.some(
                                (item) =>
                                    isFormInput(item) &&
                                    !!errors[fieldOf(item.id)],
                            )}
                            key={index}
                        >
                            {shown.items.map((item, i) =>
                                isFormButton(item) ? (
                                    <div key={i}>{itemOf(item, i)}</div>
                                ) : (
                                    itemOf(item, i)
                                ),
                            )}
                        </Group>
                    );
                })}
                {lacksCancel && !lastRow && (
                    <div className={cn('flex', 'justify-end')}>
                        {cancelOf()}
                    </div>
                )}
            </div>
            <div
                className={cn(
                    'flex',
                    'gap-2',
                    'items-center',
                    'text-muted-foreground',
                    'text-sm',

                    !waiting && 'sr-only',
                )}
                role="status"
            >
                {waiting && (
                    <>
                        <LoaderCircle
                            aria-hidden
                            className={cn(
                                'animate-spin',
                                'motion-reduce:animate-none',
                                'shrink-0',
                                'size-4',
                            )}
                        />
                        {waitingText || __('Waiting for %s…', name)}
                    </>
                )}
            </div>
            <AlertDialog
                open={!!question}
                onOpenChange={(open) => {
                    if (!open) setQuestion(null);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {question &&
                                formText(question.button.label, locale?.code)}
                        </AlertDialogTitle>
                        <AlertDialogDescription className={cn('wrap-anywhere')}>
                            {question && formText(question.text, locale?.code)}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(
                                buttonVariants({
                                    variant:
                                        question?.button.style === 'danger'
                                            ? 'destructive'
                                            : 'default',
                                }),
                            )}
                            onClick={() => {
                                if (question) press(question.button, true);
                            }}
                        >
                            {__('Confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Form>
    );
}

export { BotFormStep, type IFormSent };
