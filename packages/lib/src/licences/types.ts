/**
 * A third-party package shipped by an app or the server, with its licence.
 * The same fields everywhere: the web app's `/licences.json`, what the
 * desktop app gives (`IPlatform.licences`), the server's `GET /licences`.
 */
export interface ILicence {
    /** Its SPDX identifier (`MIT`), or several joined with AND or OR. */
    licence: string;
    /** What BusyPeople changed in it; empty: nothing. */
    modification: string;
    name: string;
    /** Its site or repository; empty when unknown. */
    source: string;
    /** The licence's text, then its notices when it has some. */
    text: string;
    /** Empty for what has none (data, models). */
    version: string;
}
