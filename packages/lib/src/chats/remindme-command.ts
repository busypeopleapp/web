/**
 * The reminder commands of the message box, kept apart from their parser
 * (and its date library, loaded only when a command is used):
 * "/remindme [me] <what> <when>", "/remind me …" (the same), and
 * "/remind \@someone <what> <when>".
 */

/** `/remindme`, at the start of a message. */
export const REMIND_ME_COMMAND = /^\/remindme(?=\s|$)/i;

/** `/remind`, at the start of a message. */
const REMIND_COMMAND = /^\/remind(?=\s|$)/i;

/** A mention token of the message body. */
const MEMBER = /^<@([0-9a-fA-F-]{36})>/;

/** A group mention: not a person to remind. */
const GROUP = /^@(?:channel|here|everyone|all)(?![\w])/i;

/** "me" (or "moi") right after `/remind`. */
const ME = /^(?:me|moi)(?=\s|$)/i;

/** Who a reminder command is for. */
export type RemindTarget =
    /** A member, by id. */
    | { id: string; kind: 'member' }
    /** A group mention: not supported. */
    | { kind: 'group' }
    /** The user. */
    | { kind: 'me' }
    /** Nobody named. */
    | { kind: 'nobody' };

/** A reminder command read: for whom, and the rest ("<what> <when>"). */
export interface IRemindCommand {
    body: string;
    target: RemindTarget;
}

/** Whether a message is a reminder command (it's then not sent). */
export function isRemindCommand(text: string): boolean {
    const start = text.trimStart();
    return REMIND_ME_COMMAND.test(start) || REMIND_COMMAND.test(start);
}

/**
 * Reads a reminder command (its body with mentions as `<@id>`): for whom,
 * and what's left. A member who is the user (`self`) is "me". `null` when
 * it isn't one.
 */
export function readRemindCommand(
    text: string,
    self: string,
): IRemindCommand | null {
    const start = text.trimStart();
    if (REMIND_ME_COMMAND.test(start)) {
        return {
            body: start.replace(REMIND_ME_COMMAND, '').trim(),
            target: { kind: 'me' },
        };
    }
    if (!REMIND_COMMAND.test(start)) return null;
    const rest = start.replace(REMIND_COMMAND, '').trim();
    if (ME.test(rest)) {
        return { body: rest.replace(ME, '').trim(), target: { kind: 'me' } };
    }
    const member = MEMBER.exec(rest);
    if (member) {
        const body = rest.slice(member[0].length).trim();
        return member[1] === self
            ? { body, target: { kind: 'me' } }
            : { body, target: { id: member[1], kind: 'member' } };
    }
    if (GROUP.test(rest)) return { body: rest, target: { kind: 'group' } };
    return { body: rest, target: { kind: 'nobody' } };
}
