/**
 * Why the secrets of a configuration couldn't be revealed, in words for
 * the user (shown as is by the `ConfigEditor`).
 */
export class RevealError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RevealError';
    }
}

/** A change a configuration file makes, as the `ConfigEditor` lists it. */
export interface IConfigEditorChange {
    /** Before, as shown (null: empty). */
    before: null | string;
    /** Its identity, to match an apply failure. */
    key: string;
    /** What changes (a key, a name and a field…). */
    label: string;
    /** 1-based. */
    line: number;
    /** After, as shown (null: empty). */
    value: null | string;
}

/** A problem on a line, as the `ConfigEditor` lists it. */
export interface IConfigEditorProblem {
    /** 1-based. */
    line: number;
    message: string;
}

/** What the `ConfigEditor` reads of a file: its changes and problems. */
export interface IConfigEditorCheck {
    changes: IConfigEditorChange[];
    problems: IConfigEditorProblem[];
}

/** A change that couldn't be applied, and why. */
export interface IConfigEditorFailure {
    key: string;
    message: string;
}

/** How a configuration's secrets are read, written out and hidden again. */
export interface IConfigEditorSecrets<S> {
    /** The file with the secrets masked again (unless changed). */
    hide: (text: string, secrets: S) => string;
    /** Reads the secrets; rejects with a `RevealError` to say why not. */
    reveal: () => Promise<S>;
    /** The file with the masked secrets written out. */
    show: (text: string, secrets: S) => string;
}
