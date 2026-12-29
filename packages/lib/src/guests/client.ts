/** The API for people outside the workspace. */
import type { ConsentAnswer } from '@busypeople/lib/chats/bot-consents';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import type { IGuestCall } from '@busypeople/lib/guests/call';
import { CLIENT_HEADER } from '@busypeople/lib/http/client-header';
import {
    type CallsrestCallAccessOutput,
    type CallsrestConsentOutput,
    GuestApi,
    type GuestApprovalOutput,
    type GuestCodeSentOutput,
    type GuestEventOutput,
    type GuestInvitationOutput,
    type GuestNewSessionOutput,
    type GuestPageOutput,
    type GuestPutEventAnswerInput,
    type GuestPutPageApprovalInput,
    type GuestSessionOutput,
} from '@busypeople/server/client/api';
import { Configuration } from '@busypeople/server/client/configuration';

import axios, { type AxiosInstance } from 'axios';

/** Carries a link's token: never `Authorization`, which is a member's. */
export const GUEST_LINK_HEADER = 'x-busypeople-guest-link';

/** Carries a guest's session, next to the link's token. */
export const GUEST_SESSION_HEADER = 'x-busypeople-guest-session';

/** An answer to an event. */
export type GuestAnswer = GuestPutEventAnswerInput['answer'];

/** A decision on a page: approved, or changes asked for. */
export type GuestDecision = NonNullable<GuestPutPageApprovalInput['decision']>;

/** What a guest is invited to. */
export type GuestInvitationKind = GuestInvitationOutput['kind'];

/**
 * An invitation to a page or a call, as its link alone tells it. `guest`
 * is who is invited (an email in a workspace): their session opens their
 * other invitations too.
 */
export type IGuestInvitation = GuestInvitationOutput;

/** A page, as someone outside the workspace reads it. */
export type IGuestPage = GuestPageOutput;

/**
 * A guest's session, when it opens. `token` lets its holder in: never
 * logged, nor put in a URL. No `name`: to give.
 */
export type IGuestSession = GuestNewSessionOutput;

/**
 * Why a guest's request failed:
 * - `bot_gone`: the bot asking for their audio left;
 * - `not_in_call`: they aren't in the call (any more);
 * - `call_early`: the event's call isn't open yet;
 * - `call_ended`: the call is over;
 * - `call_full`: it has as many people as it can take;
 * - `call_waiting`: nobody from the workspace is in it yet;
 * - `cannot_approve`: the page isn't theirs to decide on (any more);
 * - `changed`: the event or the page changed since it was read;
 * - `closed`: the event takes no answer any more (cancelled, over…);
 * - `code_expired`: the code is too old;
 * - `code_used_up`: too many wrong codes, another one is needed;
 * - `code_wrong`: see {@link guestAttemptsLeft};
 * - `expired`, `revoked`: the invitation is;
 * - `invalid_link`: the link isn't one (any more);
 * - `off`: the workspace takes no guests;
 * - `session_over`: a code is needed again;
 * - `too_many`: too many requests, for now;
 * - `unavailable`: the workspace is locked, or its calendars are off;
 * - `failed`: anything else (network, server).
 */
export type GuestFailure =
    | 'bot_gone'
    | 'call_early'
    | 'call_ended'
    | 'call_full'
    | 'call_waiting'
    | 'cannot_approve'
    | 'changed'
    | 'closed'
    | 'code_expired'
    | 'code_used_up'
    | 'code_wrong'
    | 'expired'
    | 'failed'
    | 'invalid_link'
    | 'not_in_call'
    | 'off'
    | 'revoked'
    | 'session_over'
    | 'too_many'
    | 'unavailable';

/** The failures with an error type of their own. */
const FAILURE_TYPES: Readonly<Record<string, GuestFailure>> = {
    ConsentBotGone: 'bot_gone',
    ConsentNotInCall: 'not_in_call',
    EventCallNotOpen: 'call_early',
    EventChanged: 'changed',
    EventClosed: 'closed',
    GuestAccessDisabled: 'off',
    GuestCallEnded: 'call_ended',
    GuestCallFull: 'call_full',
    GuestCallWaiting: 'call_waiting',
    GuestCannotApprove: 'cannot_approve',
    GuestCodeExpired: 'code_expired',
    GuestCodeInvalid: 'code_wrong',
    GuestCodeTooManyAttempts: 'code_used_up',
    GuestInvitationExpired: 'expired',
    GuestInvitationRevoked: 'revoked',
    GuestLinkInvalid: 'invalid_link',
    GuestLinkUnavailable: 'unavailable',
    GuestSessionInvalid: 'session_over',
    PageChanged: 'changed',
    WorkspaceLocked: 'unavailable',
};

/** The failures ending a visit: nothing more to do on the page. */
const FINAL_FAILURES: readonly GuestFailure[] = [
    'call_ended',
    'expired',
    'invalid_link',
    'off',
    'revoked',
    'unavailable',
];

/** Whether a failure ends the visit, whatever was being done. */
export function isFinalGuestFailure(failure: GuestFailure): boolean {
    return FINAL_FAILURES.includes(failure);
}

/** A number an error gives with its type, if it does. */
function errorNumber(error: unknown, key: string): null | number {
    if (!axios.isAxiosError(error)) return null;
    const body = error.response?.data as {
        data?: null | Record<string, unknown>;
    } | null;
    const value = body?.data?.[key];
    return typeof value === 'number' ? value : null;
}

/** How many codes can still be tried after a wrong one, if known. */
export function guestAttemptsLeft(error: unknown): null | number {
    return errorNumber(error, 'attempts_left');
}

/** After a code asked too soon: the wait before another, in seconds. */
export function guestRetryIn(error: unknown): null | number {
    return errorNumber(error, 'retry_in');
}

/** What the server says is wrong with the note of a decision, if it does. */
export function guestNoteError(error: unknown): null | string {
    return getServiceError(error)?.fields?.note?.join(' ') || null;
}

/**
 * Whether a refusal says itself what it is, rather than by its status: an
 * unnamed 404 says that the link is wrong, but not everywhere.
 */
export function isNamedGuestFailure(error: unknown): boolean {
    const type = getServiceErrorCode(error);
    return !!type && Object.hasOwn(FAILURE_TYPES, type);
}

/** Reads why a request of {@link GuestsClient} failed. */
export function guestFailure(error: unknown): GuestFailure {
    if (!axios.isAxiosError(error) || !error.response) return 'failed';
    const { data, status } = error.response;
    const type = (data as { type?: unknown } | null)?.type;
    if (typeof type === 'string' && Object.hasOwn(FAILURE_TYPES, type)) {
        return FAILURE_TYPES[type];
    }
    switch (status) {
        case 401:
        case 403:
        case 404:
        case 410:
            return 'invalid_link';
        case 429:
            return 'too_many';
        default:
            return 'failed';
    }
}

interface IGuestsClientOptions {
    /** What the client is (see `CLIENT_HEADER`). */
    client?: string;
    /** Their own HTTP client: nothing of a member's session in it. */
    http: AxiosInstance;
    /** The language the page is shown in now. */
    locale: () => string;
    serverURL: string;
}

/** The requests of the guests' pages. */
export class GuestsClient {
    private readonly api: GuestApi;
    private readonly options: Pick<IGuestsClientOptions, 'client' | 'locale'>;
    private reads = 0;

    constructor(options: IGuestsClientOptions) {
        this.options = options;
        this.api = new GuestApi(
            new Configuration({
                basePath: options.serverURL.replace(/\/+$/, ''),
            }),
            undefined,
            options.http,
        );
    }

    /** Lets a bot of the call have their audio, or not. */
    async answerBot(
        token: string,
        session: string,
        bot: string,
        answer: ConsentAnswer,
    ): Promise<CallsrestConsentOutput> {
        const { data } = await this.api.guestCallBotsBotConsentPut(
            token,
            bot,
            { answer },
            session,
            { headers: this.common() },
        );
        return data;
    }

    /** Records an answer: the event with it. */
    async answerEvent(
        token: string,
        input: GuestPutEventAnswerInput,
    ): Promise<GuestEventOutput> {
        const { data } = await this.api.guestEventAnswerPut(token, input, {
            headers: this.common(),
        });
        return data;
    }

    /**
     * Approves the version of the page read, or asks for changes: with a
     * note then. Again, to change the decision or the note.
     */
    async decidePage(
        token: string,
        session: string,
        input: GuestPutPageApprovalInput,
    ): Promise<GuestApprovalOutput> {
        const { data } = await this.api.guestPageApprovalPut(
            token,
            input,
            session,
            { headers: this.common() },
        );
        return data;
    }

    /** The content of a file of the page. */
    async downloadPageFile(
        token: string,
        session: string,
        id: string,
    ): Promise<Blob> {
        const { data } = await this.api.guestPageFilesIdGet(
            token,
            id,
            session,
            { ...this.read(), responseType: 'blob' },
        );
        return data as unknown as Blob;
    }

    /** What the bots of the call ask, and their answers. */
    async getBotConsents(
        token: string,
        session: string,
    ): Promise<CallsrestConsentOutput[]> {
        const { data } = await this.api.guestCallConsentGet(
            token,
            session,
            this.read(),
        );
        return data.list;
    }

    /** Where the link's call stands, and who is in it. */
    async getCall(token: string, session: string): Promise<IGuestCall> {
        const { data } = await this.api.guestCallGet(
            token,
            session,
            this.read(),
        );
        return data;
    }

    async getEvent(token: string): Promise<GuestEventOutput> {
        const { data } = await this.api.guestEventGet(token, this.read());
        return data;
    }

    async getInvitation(token: string): Promise<IGuestInvitation> {
        const { data } = await this.api.guestInvitationGet(token, this.read());
        return data;
    }

    /** The page's latest saved version. */
    async getPage(token: string, session: string): Promise<IGuestPage> {
        const { data } = await this.api.guestPageGet(
            token,
            session,
            this.read(),
        );
        return data;
    }

    /** The number of the page's latest saved version. */
    async getPageVersion(token: string, session: string): Promise<number> {
        const { data } = await this.api.guestPageVersionGet(
            token,
            session,
            this.read(),
        );
        return data.version;
    }

    /** Joins the call with a device: again, for its next access. */
    async joinCall(
        token: string,
        session: string,
        device: string,
    ): Promise<CallsrestCallAccessOutput> {
        const { data } = await this.api.guestCallJoinPost(
            token,
            { device },
            session,
            { headers: this.common() },
        );
        return data;
    }

    async leaveCall(
        token: string,
        session: string,
        device: string,
    ): Promise<void> {
        await this.api.guestCallLeavePost(token, { device }, session, {
            headers: this.common(),
        });
    }

    /** Opens a session with the code received. */
    async openSession(token: string, code: string): Promise<IGuestSession> {
        const { data } = await this.api.guestSessionPost(
            token,
            { code },
            // The user agent: the browser's own, which it sends itself.
            undefined,
            { headers: this.common() },
        );
        return data;
    }

    /** Checks a session kept from before, against this link. */
    async readSession(
        token: string,
        session: string,
    ): Promise<GuestSessionOutput> {
        const { data } = await this.api.guestSessionGet(
            token,
            session,
            this.read(),
        );
        return data;
    }

    /** Sends a code by email: the previous one no longer works. */
    async sendCode(token: string): Promise<GuestCodeSentOutput> {
        const { data } = await this.api.guestCodePost(token, {
            headers: this.common(),
        });
        return data;
    }

    async setName(
        token: string,
        session: string,
        name: string,
    ): Promise<GuestSessionOutput> {
        const { data } = await this.api.guestSessionPatch(
            token,
            { name },
            session,
            { headers: this.common() },
        );
        return data;
    }

    /** What every request says of the client. */
    private common(): Record<string, string> {
        const { client, locale } = this.options;
        return {
            'x-busypeople-locale': locale(),
            ...(client ? { [CLIENT_HEADER]: client } : {}),
        };
    }

    /**
     * What every read is sent with: an address of its own. The link is in a
     * header, so they would all share one, and some browsers keep a 410 for
     * good: an invitation that is over would then answer for the next ones.
     */
    private read() {
        this.reads += 1;
        return {
            headers: this.common(),
            params: { _: `${Date.now()}-${this.reads}` },
        };
    }
}
