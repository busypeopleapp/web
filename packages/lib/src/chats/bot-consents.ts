import type { CallsrestConsentOutput as Consent } from '@busypeople/server/client/api';

/** Whether an integration gets the user's audio. */
export type ConsentAnswer = 'accepted' | 'refused';

/**
 * Where the user's answer stands:
 * - `settled`: as shown, nothing under way;
 * - `accepting`: being recorded; the bot gets nothing yet;
 * - `accept_failed`: it couldn't be, the answer is as before;
 * - `stopping`: refused, not known to have taken effect yet;
 * - `stopped`: refused here, and confirmed;
 * - `stop_failed`: refused, but neither the media server nor the API
 *   confirms it: the audio may still go. Tried again all the while.
 */
export type ConsentProgress =
    | 'accept_failed'
    | 'accepting'
    | 'settled'
    | 'stop_failed'
    | 'stopped'
    | 'stopping';

/** What a bot of the call asks the user, and their answer. */
export interface IBotConsent extends Pick<
    Consent,
    'bot' | 'heard' | 'privacy_url' | 'reason'
> {
    /** `null`: not answered yet, so the bot gets nothing. */
    answer: ConsentAnswer | null;
    progress: ConsentProgress;
}

/** The media server's reply to a refusal. */
export type CutReply =
    /** The bot isn't in the room: nothing goes to it. */
    | 'unknown_bot'
    /** Cut; the highest answer number the server knows. */
    | number;

export interface IBotConsentsOptions {
    /** Records an answer through the API: the consent, up to date. */
    answer: (bot: string, answer: ConsentAnswer) => Promise<Consent>;
    /**
     * Refuses straight to the media server, with the last answer number
     * known; `null` when it can't be told now.
     */
    cut: (bot: string, answerNumber: number) => null | Promise<CutReply>;
    /** An error saying that nothing is left to answer: the bot or call. */
    isGone: (error: unknown) => boolean;
    onChange: (consents: IBotConsent[]) => void;
    /** Asks for {@link BotConsents.read} soon: what is known may be old. */
    readAgain: () => void;
}

/** The media server's reply is waited for this long, then asked again. */
const CUT_REPLY_MS = 3_000;
/** That many times without a reply: said, and still tried. */
const CUT_TRIES = 3;
/** Between two tries of recording a refusal: 1 s, then up to this. */
const RECORD_MAX_MS = 30_000;
/** Out of the call, a refusal is repeated that many times more. */
const TRIES_ONCE_OUT = 20;

/** A refusal made here, until something newer. */
interface IRefusal {
    /** The media server cut the audio. */
    cut: boolean;
    /** The answer number it was cut with. */
    cutNumber: number;
    /** Times the media server was asked, without a reply. */
    cutTries: number;
    /** Times the API failed to record it. */
    failures: number;
    /** The API has it. */
    recorded: boolean;
}

interface IEntry {
    acceptFailed: boolean;
    answer: ConsentAnswer | null;
    consent: Consent;
    cutTimer?: ReturnType<typeof setTimeout>;
    /** The highest answer number known. */
    known: number;
    recordTimer?: ReturnType<typeof setTimeout>;
    refusal: IRefusal | null;
    /** The answer still to record, if any. */
    wanted: ConsentAnswer | null;
    working: boolean;
}

/**
 * The user's answers to the bots of a call. An acceptance only goes
 * through the API, once. A refusal goes to the API, repeated until it is
 * recorded, and straight to the media server, which works while the API
 * is down. Answers are recorded one at a time, in order: a refusal always
 * before the acceptance that follows it, or the API would take that one
 * for the answer it already has.
 */
export class BotConsents {
    private readonly entries = new Map<string, IEntry>();
    /** In the room of a media server that takes refusals. */
    private online = false;
    private readonly options: IBotConsentsOptions;
    private out = false;

    constructor(options: IBotConsentsOptions) {
        this.options = options;
    }

    accept(bot: string) {
        const entry = this.entries.get(bot);
        if (!entry || entry.wanted === 'accepted') return;
        if (entry.answer === 'accepted') return;
        entry.wanted = 'accepted';
        entry.acceptFailed = false;
        void this.record(bot, entry);
        this.emit();
    }

    /** Back in the call it had left. */
    comeBack() {
        this.out = false;
        this.emit();
    }

    /**
     * In the room (again), of a media server that takes refusals or not:
     * it is told again those that aren't known to be recorded.
     */
    connected(refuses: boolean) {
        this.online = refuses;
        for (const [bot, entry] of this.entries) {
            const { refusal } = entry;
            if (!refusal || (refusal.recorded && refusal.cut)) continue;
            // Perhaps another server: what the last one cut says nothing.
            refusal.cut = false;
            refusal.cutTries = 0;
            if (refuses) this.cut(bot, entry);
        }
        this.emit();
    }

    disconnected() {
        this.online = false;
        for (const entry of this.entries.values()) clearTimeout(entry.cutTimer);
        this.emit();
    }

    /** Out of the call: only refusals not recorded yet go on. */
    leave() {
        this.out = true;
        this.online = false;
        for (const [bot, entry] of this.entries) {
            clearTimeout(entry.cutTimer);
            if (!entry.refusal || entry.refusal.recorded) this.drop(bot);
            else {
                entry.wanted = 'refused';
                entry.refusal.failures = 0;
            }
        }
    }

    /** The consents, as just read: those of every bot that joined. */
    read(list: Consent[]) {
        const there = new Set(list.map((c) => c.bot));
        for (const bot of [...this.entries.keys()]) {
            if (!there.has(bot)) this.drop(bot);
        }
        for (const consent of list) this.learn(consent);
        this.emit();
    }

    refuse(bot: string) {
        const entry = this.entries.get(bot);
        if (!entry) return;
        // Refused already, unless changing one's mind right now.
        if (entry.answer === 'refused' && entry.wanted !== 'accepted') return;
        if (entry.refusal && !entry.refusal.recorded) {
            // Its acceptance waited for it: only the refusal is left.
            entry.wanted = 'refused';
            entry.answer = 'refused';
            this.emit();
            return;
        }
        entry.answer = 'refused';
        entry.acceptFailed = false;
        entry.wanted = 'refused';
        entry.refusal = {
            cut: false,
            cutNumber: -1,
            cutTries: 0,
            failures: 0,
            recorded: false,
        };
        if (this.online) this.cut(bot, entry);
        void this.record(bot, entry);
        this.emit();
    }

    /** Tells the media server, until it replies. */
    private cut(bot: string, entry: IEntry) {
        clearTimeout(entry.cutTimer);
        const { known, refusal } = entry;
        if (!refusal || !this.online) return;
        const current = () =>
            this.entries.get(bot) === entry && entry.refusal === refusal;
        entry.cutTimer = setTimeout(() => {
            if (!current() || refusal.cut) return;
            refusal.cutTries++;
            this.cut(bot, entry);
            this.emit();
        }, CUT_REPLY_MS);
        void this.options.cut(bot, known)?.then((reply) => {
            if (!current()) return;
            clearTimeout(entry.cutTimer);
            const number = reply === 'unknown_bot' ? known : reply;
            refusal.cutTries = 0;
            refusal.cutNumber = Math.max(refusal.cutNumber, number);
            // An acceptance sent before the refusal came back meanwhile,
            // with a number the server didn't have.
            const newer =
                entry.known > refusal.cutNumber &&
                entry.consent.answer === 'accepted';
            entry.known = Math.max(entry.known, number);
            refusal.cut = !newer;
            if (newer) this.cut(bot, entry);
            this.emit();
        });
    }

    private drop(bot: string) {
        const entry = this.entries.get(bot);
        clearTimeout(entry?.cutTimer);
        clearTimeout(entry?.recordTimer);
        this.entries.delete(bot);
    }

    private emit() {
        if (this.out) return;
        this.options.onChange(
            [...this.entries.values()].map((entry) => ({
                answer: entry.answer,
                bot: entry.consent.bot,
                heard: entry.consent.heard,
                privacy_url: entry.consent.privacy_url,
                progress: this.progress(entry),
                reason: entry.consent.reason,
            })),
        );
    }

    /** An answer couldn't be recorded; whether to stop there for now. */
    private failed(
        bot: string,
        entry: IEntry,
        answer: ConsentAnswer,
        refusal: IRefusal | null,
    ): boolean {
        if (answer === 'accepted') {
            // Refused meanwhile: that goes next.
            if (entry.wanted !== 'accepted') return false;
            // Never repeated by itself; it may have been recorded though.
            entry.wanted = null;
            entry.acceptFailed = true;
            this.options.readAgain();
            return true;
        }
        // Recorded another way meanwhile.
        if (!refusal || refusal.recorded) return !entry.wanted;
        refusal.failures++;
        if (entry.wanted === 'accepted') {
            // The acceptance can't go before it: the refusal holds.
            entry.wanted = 'refused';
            entry.acceptFailed = true;
        }
        if (this.out && refusal.failures > TRIES_ONCE_OUT) {
            this.drop(bot);
            return true;
        }
        entry.recordTimer = setTimeout(
            () => void this.record(bot, entry),
            Math.min(1_000 * 2 ** (refusal.failures - 1), RECORD_MAX_MS),
        );
        return true;
    }

    /** What the API says of a consent, unless something newer is known. */
    private learn(consent: Consent) {
        const { answer, answer_number: number, bot } = consent;
        const entry = this.entries.get(bot);
        if (!entry) {
            this.entries.set(bot, {
                acceptFailed: false,
                answer,
                consent,
                known: number,
                refusal: null,
                wanted: null,
                working: false,
            });
            return;
        }
        if (number < entry.known) {
            // Older than what is known: only who is heard is of use.
            entry.consent = { ...entry.consent, heard: consent.heard };
            return;
        }
        const newer = number > entry.known;
        entry.consent = consent;
        entry.known = number;
        const { refusal } = entry;
        if (refusal && !refusal.recorded) {
            if (!newer) return;
            if (answer === 'refused') {
                // Recorded another way: by the media server.
                refusal.recorded = true;
                if (entry.wanted === 'refused') entry.wanted = null;
            } else if (refusal.cut && number > refusal.cutNumber) {
                // Accepted before the refusal, known after it.
                refusal.cut = false;
                this.cut(bot, entry);
            }
            return;
        }
        if (entry.wanted || !newer) return;
        // Answered on another device, or the refusal made here, recorded.
        entry.answer = answer;
        entry.acceptFailed = false;
        if (refusal && answer === 'accepted') {
            clearTimeout(entry.cutTimer);
            entry.refusal = null;
        }
    }

    private progress(entry: IEntry): ConsentProgress {
        if (entry.wanted === 'accepted') return 'accepting';
        const { refusal } = entry;
        if (refusal) {
            // In the room, only the media server knows whether the audio
            // still goes: it and the API may be cut off from each other.
            const stopped = refusal.cut || (refusal.recorded && !this.online);
            if (!stopped) {
                const silent = !this.online || refusal.cutTries >= CUT_TRIES;
                return silent && (refusal.failures > 0 || this.online)
                    ? 'stop_failed'
                    : 'stopping';
            }
            if (!entry.acceptFailed) return 'stopped';
        }
        return entry.acceptFailed ? 'accept_failed' : 'settled';
    }

    /** Records what is wanted, one answer at a time. */
    private async record(bot: string, entry: IEntry) {
        if (entry.working) return;
        entry.working = true;
        clearTimeout(entry.recordTimer);
        while (entry.wanted && this.entries.get(bot) === entry) {
            const { refusal } = entry;
            const owed = !!refusal && !refusal.recorded;
            const answer = owed ? 'refused' : entry.wanted;
            try {
                const consent = await this.options.answer(bot, answer);
                if (this.entries.get(bot) !== entry) break;
                if (answer === 'refused') {
                    if (refusal) refusal.recorded = true;
                    if (entry.wanted === 'refused') entry.wanted = null;
                    this.learn(consent);
                } else {
                    const refused = entry.wanted !== 'accepted';
                    if (!refused) {
                        clearTimeout(entry.cutTimer);
                        entry.refusal = null;
                        entry.wanted = null;
                        entry.answer = 'accepted';
                    }
                    // Refused meanwhile: the media server may need this
                    // acceptance's number, and the refusal goes next.
                    this.learn(consent);
                }
            } catch (err) {
                if (this.entries.get(bot) !== entry) break;
                if (this.options.isGone(err)) {
                    this.drop(bot);
                    this.options.readAgain();
                    break;
                }
                if (this.failed(bot, entry, answer, refusal)) break;
            }
            this.emit();
        }
        entry.working = false;
        this.emit();
    }
}
