/** Most buttons under a message (the server's limit). */
const ACTIONS_MAX = 5;

/** The language every button is named in. */
const DEFAULT_LOCALE = 'en_US';

/** The shape of Lucide's names. */
const ICON = /^[a-z0-9-]{1,64}$/;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** What using a button does. */
export type ActionTarget =
    | { calendar: string; id: string; type: 'event' }
    | {
          /** The first form, as sent (see `readForm`); absent: asked for. */
          form?: unknown;
          key: string;
          type: 'form';
      }
    | { id: string; type: 'chat' | 'page' | 'project' }
    | { key: string; type: 'callback' }
    | { number: number; type: 'task' }
    | { type: 'integration' | 'reminders' | 'settings' }
    | { type: 'url'; url: string };

/** How a button looks; plain without one. */
export type ActionStyle = 'danger' | 'info' | 'primary';

/** A Lucide icon beside a button's name: it only decorates. */
export interface IActionIcon {
    /** Its shape is right, but Lucide may have none of this name. */
    name: string;
    position: 'left' | 'right';
}

interface IActionLook {
    icon?: IActionIcon;
    /** What it shows, by locale. */
    name: Readonly<Record<string, string>>;
    style?: ActionStyle;
}

/** A button that only shows its name: what became of one that worked. */
export interface IDisabledAction extends IActionLook {
    disabled: true;
}

/** A button that does something, unless it expired or was used. */
export interface IUsableAction extends IActionLook {
    disabled?: false;
    /** When it stops working (ISO 8601). */
    expiresAt?: string;
    /** A callback or a form that works for the first person only. */
    once: boolean;
    target: ActionTarget;
    /** Who used a callback or a form that works once, and when. */
    used?: { at: string; by: null | string };
}

/** A button under a bot's message: only one not `disabled` has a target. */
export type MessageAction = IDisabledAction | IUsableAction;

type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
    return typeof value === 'string' && value.trim() !== '';
}

function isId(value: unknown): value is string {
    return typeof value === 'string' && UUID.test(value);
}

function isDate(value: unknown): value is string {
    return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

// An https address without credentials (which can pass for its host), as
// the browser reads it: what is shown is where it goes.
function readURL(value: unknown): null | string {
    if (typeof value !== 'string' || !URL.canParse(value)) return null;
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password
        ? url.href
        : null;
}

/** The icon of a button, on the left unless it says right; else none. */
export function readActionIcon(value: unknown): IActionIcon | undefined {
    if (!isFields(value)) return undefined;
    const { name, position } = value;
    return typeof name === 'string' && ICON.test(name)
        ? { name, position: position === 'right' ? 'right' : 'left' }
        : undefined;
}

/** What a button does, or what a form opens at its end; null: unknown. */
export function readActionTarget(value: unknown): ActionTarget | null {
    if (!isFields(value)) return null;
    const { calendar, id, key, number, type } = value;
    switch (type) {
        case 'callback':
            return typeof key === 'string' && key ? { key, type } : null;
        case 'chat':
        case 'page':
        case 'project':
            return isId(id) ? { id, type } : null;
        case 'event':
            return isId(id) && isId(calendar) ? { calendar, id, type } : null;
        case 'form':
            if (typeof key !== 'string' || !key) return null;
            return isFields(value.form)
                ? { form: value.form, key, type }
                : { key, type };
        case 'integration':
        case 'reminders':
        case 'settings':
            return { type };
        case 'task':
            return Number.isSafeInteger(number) && (number as number) > 0
                ? { number: number as number, type }
                : null;
        case 'url': {
            const url = readURL(value.url);
            return url ? { type, url } : null;
        }
        default:
            return null;
    }
}

function readAction(value: unknown): MessageAction | null {
    if (!isFields(value) || !isFields(value.name)) return null;
    const name = Object.fromEntries(
        Object.entries(value.name).filter((entry): entry is [string, string] =>
            isText(entry[1]),
        ),
    );
    if (!Object.hasOwn(name, DEFAULT_LOCALE)) return null;
    const look: IActionLook = { name };
    const { expires_at: expiresAt, style, used } = value;
    if (style === 'danger' || style === 'info' || style === 'primary') {
        look.style = style;
    }
    const icon = readActionIcon(value.icon);
    if (icon) look.icon = icon;
    if (value.disabled === true) return { ...look, disabled: true };

    const target = readActionTarget(value.target);
    if (!target) return null;
    const action: IUsableAction = { ...look, once: false, target };
    // A limit that can't be read: not shown, rather than without it.
    if (expiresAt !== undefined && expiresAt !== null) {
        if (!isDate(expiresAt)) return null;
        action.expiresAt = expiresAt;
    }
    if (target.type === 'callback' || target.type === 'form') {
        action.once = value.once === true;
        if (used !== undefined && used !== null) {
            if (!isFields(used) || !isDate(used.at)) return null;
            action.used = { at: used.at, by: isId(used.by) ? used.by : null };
        }
    }
    return action;
}

/**
 * The buttons of a message, from its payload: none on an older server.
 * One this version doesn't know (its target's type), or that lacks
 * something, is left out. Only a bot's message has any: check its author.
 *
 * @param payload - The payload of the message, or of an earlier version.
 */
export function messageActions(payload: unknown): MessageAction[] {
    if (!isFields(payload) || !Array.isArray(payload.actions)) return [];
    return payload.actions
        .slice(0, ACTIONS_MAX)
        .map(readAction)
        .filter((a) => a !== null);
}

/** A button's name in the reader's language (`fr_FR`), else in English. */
export function actionName(action: MessageAction, locale?: string): string {
    return locale && Object.hasOwn(action.name, locale)
        ? action.name[locale]
        : action.name[DEFAULT_LOCALE];
}

/** Whether a button stopped working at `now` (milliseconds). */
export function isActionExpired(action: MessageAction, now: number): boolean {
    return (
        !action.disabled &&
        !!action.expiresAt &&
        Date.parse(action.expiresAt) <= now
    );
}

/** When the next button still working at `now` stops, in milliseconds. */
export function nextActionExpiry(
    actions: MessageAction[],
    now: number,
): null | number {
    const times = actions
        .flatMap((a) => (!a.disabled && a.expiresAt ? [a.expiresAt] : []))
        .map((at) => Date.parse(at))
        .filter((at) => at > now);
    return times.length ? Math.min(...times) : null;
}

/** Whether only the workspace's admins see a button. */
export function isAdminAction(action: MessageAction): boolean {
    if (action.disabled) return false;
    const { type } = action.target;
    return type === 'integration' || type === 'settings';
}
