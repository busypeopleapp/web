import * as React from 'react';

import {
    type FormValue,
    formText,
    type IFormSubmit,
} from '@busypeople/lib/chats/forms/read';
import {
    type IFormSession,
    isFormOver,
} from '@busypeople/lib/chats/forms/session';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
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
import {
    BotFormStep,
    type IFormSent,
} from '@busypeople/ui/components/bot-form-step';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import type { IBotFormButton } from '@busypeople/ui/hooks/bot-forms/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useMediaQuery } from '@busypeople/ui/hooks/use-media-query';
import useReturnFocus from '@busypeople/ui/hooks/use-return-focus';
import { buttonVariants } from '@busypeople/ui/lib/button';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink, LoaderCircle } from 'lucide-react';

/** Below, the window comes from the bottom of the screen. */
const SMALL = '(max-width: 639px)';

/** The form shown, and how far it is. */
interface IShownForm {
    button: IBotFormButton;
    /** It can't be sent any more: what was typed can only be read. */
    closed: boolean;
    /** Names it among the forms opened, another each time it is shown. */
    id: string;
    pressed: IFormSubmit | null;
    /** Why the last request failed. */
    problem: null | string;
    sending: boolean;
    session: IFormSession;
}

interface IBotFormWindowProps {
    /** Null: closed. */
    form: IShownForm | null;
    /** Whether something was typed that would be lost. */
    hasTyped: () => boolean;
    /** Ends the form, without sending it. */
    onCancel: () => void;
    /** Closes the window, which keeps the form as it was submitted last. */
    onClose: () => void;
    /** Opens another form, once this one is over. */
    onRestart: () => void;
    /** Opens the form again, when it couldn't be. */
    onRetry: () => void;
    /** Sends the form. */
    onSubmit: (
        button: IFormSubmit,
        values: Record<string, FormValue>,
    ) => Promise<IFormSent>;
    /** Whether something was typed that the server doesn't have. */
    onTyped: (typed: boolean) => void;
}

/** What loses something typed: the form ended, left, or opened again. */
type Leaving = 'cancel' | 'close' | 'restart';

/** What the window says over the form, or instead of it. */
function Notice({
    form: { button, closed, problem, session },
    onRestart,
    onRetry,
}: Pick<IBotFormWindowProps, 'onRestart' | 'onRetry'> & {
    form: IShownForm;
}) {
    const { __, locale } = useI18N();
    if (session.unsupported) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Update the app to open this form.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (isFormOver(session.state) && session.state !== 'done') {
        return (
            <Alert variant="warning">
                <AlertDescription>
                    {session.state === 'expired'
                        ? __('This form was open for too long: it has expired.')
                        : session.state === 'failed'
                          ? __('%s didn’t answer.', button.name)
                          : __('This form is closed.')}
                    <Button
                        className={cn('mt-2')}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={onRestart}
                    >
                        {__('Start again')}
                    </Button>
                </AlertDescription>
            </Alert>
        );
    }
    const said = session.state === 'open' ? session.message : null;
    const text =
        problem ??
        (session.state === 'open' && session.failed
            ? __(
                  '%s didn’t answer in time. What you typed is still here: try again.',
                  button.name,
              )
            : said && formText(said, locale?.code));
    if (!text) return null;
    return (
        // Said again when it comes back the same.
        <Alert key={session.answer} variant="destructive">
            <AlertDescription className={cn('wrap-anywhere')}>
                {text}
                {session.state === 'opening' && !closed && (
                    <Button
                        className={cn('mt-2')}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={onRetry}
                    >
                        {__('Try again')}
                    </Button>
                )}
            </AlertDescription>
        </Alert>
    );
}

/** The end of a form that leads to a site: the user opens it. */
function Done({
    onClose,
    session,
}: {
    onClose: () => void;
    session: IFormSession;
}) {
    const { __, __p, locale } = useI18N();
    const url = session.open?.type === 'url' ? session.open.url : null;
    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <p className={cn('text-sm', 'wrap-anywhere')} role="status">
                {session.message
                    ? formText(session.message, locale?.code)
                    : __p('bot-form', 'Done.')}
            </p>
            {url && (
                <Button asChild className={cn('self-start')} onClick={onClose}>
                    <a href={url} rel="noopener noreferrer" target="_blank">
                        <ExternalLink aria-hidden />
                        {__p('link-action', 'Open')}
                        <span className={cn('sr-only')}>
                            {__('(opens in a new tab)')}
                        </span>
                    </a>
                </Button>
            )}
            {url && (
                <p
                    className={cn(
                        'break-all',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {url}
                </p>
            )}
        </div>
    );
}

/**
 * The window of a bot's form: a dialog, or a sheet from the bottom on a
 * small screen. It always says who asks, and goes from step to step.
 * Closing it keeps the form, as submitted last; its Cancel button ends it.
 * Both ask before losing something typed.
 */
function BotFormWindow({
    form: current,
    hasTyped,
    onCancel,
    onClose,
    onRestart,
    onRetry,
    onSubmit,
    onTyped,
}: IBotFormWindowProps) {
    const { __, locale } = useI18N();
    const small = useMediaQuery(SMALL);
    const title = React.useRef<HTMLHeadingElement>(null);
    // What would lose something typed, until the user agrees.
    const [leaving, setLeaving] = React.useState<Leaving | null>(null);
    // Still shown while the window goes away.
    const [last, setLast] = React.useState(current);
    if (current && current !== last) setLast(current);
    const form = current ?? last;
    // The integration often replaces its buttons once the form is done.
    useReturnFocus(!!current, form?.button.returnTo);

    // Another step: its title is read out, and the keyboard starts there.
    const step = form?.session.step ?? 0;
    const isOpen = !!current;
    const before = React.useRef({ isOpen, step });
    React.useEffect(() => {
        const { isOpen: wasOpen, step: was } = before.current;
        before.current = { isOpen, step };
        if (isOpen && wasOpen && step !== was) title.current?.focus();
    }, [isOpen, step]);

    const ways = { cancel: onCancel, close: onClose, restart: onRestart };
    const leave = (way: Leaving) => {
        if (hasTyped()) setLeaving(way);
        else ways[way]();
    };

    if (!form) return null;
    const { button, session } = form;
    const locales = locale?.code;
    const name = session.form
        ? formText(session.form.title, locales)
        : button.name;
    const description =
        session.form?.description &&
        formText(session.form.description, locales);
    const asks = (
        <span className={cn('flex', 'gap-2', 'items-center', 'min-w-0')}>
            <MemberPicture
                bot={button.bot}
                colorKey={button.bot.id}
                name={button.name}
                size="sm"
                title=""
            />
            <span className={cn('truncate')}>
                {__('Form of %s', button.name)}
            </span>
        </span>
    );
    const titleProps = {
        className: cn('leading-snug', 'outline-none', 'wrap-anywhere'),
        ref: title,
        tabIndex: -1,
    };

    const over = isFormOver(session.state);
    const body = (
        <div
            className={cn('flex', 'flex-col', 'gap-4', 'min-w-0')}
            data-slot="bot-form"
            data-state={session.state}
        >
            {session.state === 'done' ? (
                <Done session={session} onClose={onClose} />
            ) : (
                <>
                    <Notice
                        form={form}
                        onRestart={() => leave('restart')}
                        onRetry={onRetry}
                    />
                    {session.form ? (
                        <BotFormStep
                            form={session.form}
                            key={`${form.id}:${session.step}`}
                            name={button.name}
                            over={over || form.closed}
                            pressed={form.pressed}
                            session={session}
                            waiting={
                                form.sending || session.state === 'waiting'
                            }
                            onCancel={() => leave('cancel')}
                            onSubmit={onSubmit}
                            onTyped={onTyped}
                        />
                    ) : (
                        !over &&
                        !session.unsupported &&
                        !form.problem && (
                            <div
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                                role="status"
                            >
                                <LoaderCircle
                                    aria-hidden
                                    className={cn(
                                        'animate-spin',
                                        'motion-reduce:animate-none',
                                        'size-4',
                                    )}
                                />
                                {__('Waiting for %s…', button.name)}
                            </div>
                        )
                    )}
                </>
            )}
            <AlertDialog
                open={!!leaving}
                onOpenChange={(open) => {
                    if (!open) setLeaving(null);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Discard what you typed?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {leaving === 'close' && !over
                                ? __(
                                      'It was not sent, and will be lost. The form itself stays open: you can come back to it from the same button.',
                                  )
                                : __('It was not sent, and will be lost.')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            {__('Keep editing')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(
                                buttonVariants({ variant: 'destructive' }),
                            )}
                            onClick={() => leaving && ways[leaving]()}
                        >
                            {__('Discard')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );

    const onOpenChange = (open: boolean) => {
        if (!open) leave('close');
    };
    // Nothing to type in on a phone until asked: no keyboard over the form.
    if (small) {
        return (
            <Sheet open={isOpen} onOpenChange={onOpenChange}>
                <SheetContent
                    className={cn(
                        'gap-0',
                        'max-h-[90dvh]',
                        'overflow-y-auto',
                        'pb-[env(safe-area-inset-bottom)]',
                        'rounded-t-xl',
                    )}
                    side="bottom"
                    onOpenAutoFocus={(e) => {
                        e.preventDefault();
                        title.current?.focus();
                    }}
                >
                    <SheetHeader className={cn('pr-12')}>
                        <div className={cn('text-muted-foreground', 'text-sm')}>
                            {asks}
                        </div>
                        <SheetTitle {...titleProps}>{name}</SheetTitle>
                        <SheetDescription
                            className={cn(!description && 'sr-only')}
                        >
                            {description || __('Form of %s', button.name)}
                        </SheetDescription>
                    </SheetHeader>
                    <div className={cn('p-4', 'pt-0')}>{body}</div>
                </SheetContent>
            </Sheet>
        );
    }
    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent
                onOpenAutoFocus={(e) => {
                    // The first thing to fill in; Radix takes the rest.
                    const first = (
                        e.currentTarget as HTMLElement
                    ).querySelector<HTMLElement>(
                        '[data-slot="field"] :is(input, textarea, button, [role="radio"]):not(:disabled, [tabindex="-1"])',
                    );
                    e.preventDefault();
                    (first ?? title.current)?.focus();
                }}
            >
                <DialogHeader className={cn('sm:text-left', 'text-left')}>
                    <div className={cn('text-muted-foreground', 'text-sm')}>
                        {asks}
                    </div>
                    <DialogTitle {...titleProps}>{name}</DialogTitle>
                    <DialogDescription
                        className={cn(!description && 'sr-only')}
                    >
                        {description || __('Form of %s', button.name)}
                    </DialogDescription>
                </DialogHeader>
                {body}
            </DialogContent>
        </Dialog>
    );
}

export { BotFormWindow, type IBotFormWindowProps, type IShownForm };
