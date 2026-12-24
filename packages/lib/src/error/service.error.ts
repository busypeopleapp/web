import { capitalize } from '@busypeople/lib/strings/utils';
import {
    ResterrorsError,
    ResterrorsErrorTypeEnum,
} from '@busypeople/server/client/api';

const validTypes = new Set<string>(Object.values(ResterrorsErrorTypeEnum));

interface IAxiosServiceError {
    response: {
        data: ResterrorsError;
    };
}

/**
 * Tells if value is a service error.
 *
 * Checks whether the value is an Axios error whose `response.data`
 * conforms to {@link ResterrorsError}.
 *
 * @param error - The value to check.
 */
export function isServiceError(error: unknown): error is IAxiosServiceError {
    if (typeof error !== 'object' || error === null || !('response' in error)) {
        return false;
    }

    const { response } = error as { response: unknown };

    if (
        typeof response !== 'object' ||
        response === null ||
        !('data' in response)
    ) {
        return false;
    }

    const { data } = response as { data: unknown };

    if (typeof data !== 'object' || data === null) {
        return false;
    }

    const record = data as Record<string, unknown>;

    return (
        typeof record.type === 'string' &&
        validTypes.has(record.type) &&
        typeof record.message === 'string'
    );
}

/**
 * Extracts the {@link ResterrorsError} from an Axios error, or `null`.
 *
 * @param error - The value to check.
 */
export function getServiceError(error: unknown): ResterrorsError | null {
    if (isServiceError(error)) {
        return error.response.data;
    }
    return null;
}

/**
 * Returns the {@link ResterrorsErrorTypeEnum} from an Axios error, or `null`.
 *
 * @param error - The value to check.
 */
export function getServiceErrorCode(
    error: unknown,
): ResterrorsErrorTypeEnum | null {
    return getServiceError(error)?.type ?? null;
}

/**
 * Returns the decoded error message from an Axios service error,
 * or `'Unknown error'` when the value is not a service error.
 *
 * @param error - The value to check.
 */
export function getServiceErrorMessage(error: unknown): string {
    const serviceError = getServiceError(error);
    if (serviceError) {
        return decodeURI(serviceError.message) || 'Unknown service error';
    }
    return 'Unknown error';
}

/**
 * Returns the first of the details of an Axios service error, as a sentence
 * (they are written in lowercase, to follow a message), or `null` when it has
 * none. The server translates them: "An invitation can be sent once an hour:
 * next one from…".
 *
 * @param error - The value to check.
 */
export function getServiceErrorDetail(error: unknown): null | string {
    const detail = getServiceError(error)?.details?.find((d) => d.trim());
    return detail ? capitalize(detail.trim()) : null;
}

/**
 * Tells if the provided error is a "server" service error.
 *
 * @param error - The error to check.
 */
export function isServerError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.Server;
}

/**
 * Tells if the provided error is a "bad request" service error.
 *
 * @param error - The error to check.
 */
export function isBadRequestError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.BadRequest;
}

/**
 * Tells if the provided error is a "bad authentication" service error.
 *
 * @param error - The error to check.
 */
export function isBadAuthenticationError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.BadAuthentication
    );
}

/**
 * Tells if the provided error refuses a session opened in another workspace
 * (`SessionWrongWorkspace`, a 401): the session is no good here.
 *
 * @param error - The error to check.
 */
export function isSessionWrongWorkspaceError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.SessionWrongWorkspace
    );
}

/**
 * Tells if the provided error refuses a user whose email is outside the
 * workspace's allowed email domains (`EmailDomainNotAllowed`, a 401): at
 * sign-in, once the credentials are checked, or on any request of a session
 * after an admin changed the domains.
 *
 * @param error - The error to check.
 */
export function isEmailDomainNotAllowedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.EmailDomainNotAllowed
    );
}

/**
 * Tells if the provided error refuses allowed email domains that would
 * exclude the admin saving them (`SelfExcluded`, a 422).
 *
 * @param error - The error to check.
 */
export function isSelfExcludedError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.SelfExcluded;
}

/**
 * Tells if the provided error refuses a session that did not pass a second
 * factor where one is required (`MfaRequired`, a 401: sign in again with
 * it).
 *
 * @param error - The error to check.
 */
export function isMfaRequiredError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.MfaRequired;
}

/**
 * Tells if the provided error refuses a second factor (`MfaInvalid`, a
 * 401): a wrong code, or a security key refused (or its ceremony expired).
 *
 * @param error - The error to check.
 */
export function isMfaInvalidError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.MfaInvalid;
}

/**
 * Tells if the provided error ends a sign-in's second factor challenge
 * that expired (`MfaChallengeExpired`, a 401: sign in again).
 *
 * @param error - The error to check.
 */
export function isMfaChallengeExpiredError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.MfaChallengeExpired
    );
}

/**
 * Tells if the provided error ends a challenge that took all its attempts
 * (`MfaTooManyAttempts`, a 429: sign in again).
 *
 * @param error - The error to check.
 */
export function isMfaTooManyAttemptsError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.MfaTooManyAttempts
    );
}

/**
 * How many codes a challenge still takes after a wrong one (`MfaInvalid`'s
 * `data.attempts_left`), or `null`.
 *
 * @param error - The error to read.
 */
export function getMfaAttemptsLeft(error: unknown): null | number {
    return getServiceError(error)?.data?.attempts_left ?? null;
}

/**
 * How many seconds to wait before trying again, as a `RateLimit` error says
 * it (`data.retry_in`: an invitation sent again too soon), or `null`.
 *
 * @param error - The error to read.
 */
export function getRetryIn(error: unknown): null | number {
    return getServiceError(error)?.data?.retry_in ?? null;
}

/**
 * Tells if the provided error ends the session because the workspace no
 * longer allows the method it was opened with (`SignInMethodRevoked`, a
 * 401 on any workspace request; `data.method` names it).
 *
 * @param error - The error to check.
 */
export function isSignInMethodRevokedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.SignInMethodRevoked
    );
}

/**
 * Tells if the provided error refuses a page past the end of a paginated
 * list (`416 RangeNotSatisfiable`): items went away while paging. Read the
 * list again from its first page.
 *
 * @param error - The error to check.
 */
export function isRangeNotSatisfiableError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.RangeNotSatisfiable
    );
}

/**
 * Tells if the provided error says the session ended (`SessionEnded`, a
 * 401): signed out, from another session or with a password change. Its
 * reason is in `data.end_reason` (see `sessionEndReason`).
 *
 * @param error - The error to check.
 */
export function isSessionEndedError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.SessionEnded;
}

/**
 * Why a session ended, as a `SessionEnded` error says it
 * (`data.end_reason`), or `null`.
 *
 * @param error - The error to read.
 */
export function getEndReason(error: unknown): null | string {
    return getServiceError(error)?.data?.end_reason ?? null;
}

/**
 * The sign-in method an error names (`data.method`, as on
 * `SignInMethodRevoked`), or `null`.
 *
 * @param error - The error to read.
 */
export function getErrorMethod(error: unknown): null | string {
    return getServiceError(error)?.data?.method ?? null;
}

/**
 * Tells if the provided error refuses turning passwords off in a
 * workspace without its own identity provider (`PasswordOffRefused`, a
 * 422).
 *
 * @param error - The error to check.
 */
export function isPasswordOffRefusedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.PasswordOffRefused
    );
}

/**
 * Tells if the provided error refuses signing in to an account whose
 * invitation is not accepted yet (`AccountNotActivated`, a 401 of a sign-in
 * checked at a workspace's LDAP directory).
 *
 * @param error - The error to check.
 */
export function isAccountNotActivatedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.AccountNotActivated
    );
}

/**
 * Tells if the provided error says the workspace's LDAP directory could
 * not be reached (`DirectoryUnavailable`, a 503 of a sign-in or a
 * re-authentication).
 *
 * @param error - The error to check.
 */
export function isDirectoryUnavailableError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.DirectoryUnavailable
    );
}

/**
 * Tells if the provided error refuses unlinking the last way to sign in
 * to an account (`LastSignInMethod`, a 422).
 *
 * @param error - The error to check.
 */
export function isLastSignInMethodError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.LastSignInMethod
    );
}

/**
 * Tells if the provided error says a domain's verification record was not
 * found (`DomainNotVerified`, a 422; `details` says when the DNS did not
 * answer).
 *
 * @param error - The error to check.
 */
export function isDomainNotVerifiedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.DomainNotVerified
    );
}

/**
 * Tells if the provided error says another workspace verified the domain
 * (`DomainTaken`, a 409).
 *
 * @param error - The error to check.
 */
export function isDomainTakenError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.DomainTaken;
}

/**
 * Tells if the provided error asks the user to add a second factor before
 * anything else (`MfaEnrollmentRequired`, a 403 that keeps the session).
 *
 * @param error - The error to check.
 */
export function isMfaEnrollmentRequiredError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.MfaEnrollmentRequired
    );
}

/**
 * Tells if the provided error asks the user to confirm it is them first
 * (`RecentAuthRequired`, a 403 that keeps the session).
 *
 * @param error - The error to check.
 */
export function isRecentAuthRequiredError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.RecentAuthRequired
    );
}

/**
 * Tells if the provided error says the user has no second factor (of the
 * kind asked) where one is needed (`MfaNotSetUp`, a 422): requiring one
 * without having one, or a security key without one.
 *
 * @param error - The error to check.
 */
export function isMfaNotSetUpError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.MfaNotSetUp;
}

/**
 * Tells if the provided error is a "forbidden" service error.
 *
 * @param error - The error to check.
 */
export function isForbiddenError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.Forbidden;
}

/**
 * Tells if the provided error is a refusal outside the workspace's working
 * hours (a 403 of its own type).
 *
 * @param error - The error to check.
 */
export function isOutsideWorkHoursError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.OutsideWorkHours
    );
}

/**
 * Tells if the provided error is a write refused because the workspace is
 * read-only (a 403 of its own type).
 *
 * @param error - The error to check.
 */
export function isWorkspaceReadOnlyError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.WorkspaceReadOnly
    );
}

/**
 * Tells if the provided error is a request refused because the workspace
 * is locked (a 403 of its own type, reads included).
 *
 * @param error - The error to check.
 */
export function isWorkspaceLockedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.WorkspaceLocked
    );
}

/**
 * Tells if the provided error is a change refused to instance admins
 * because the SaaS selling the instance manages the plan or workspace (a
 * 403 of its own type).
 *
 * @param error - The error to check.
 */
export function isSaaSManagedError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.SaaSManaged;
}

/**
 * Tells if the provided error is a refusal because the member is the last
 * admin of a workspace with other members (409 LastAdmin): another member
 * must be made an admin first.
 *
 * @param error - The error to check.
 */
export function isLastAdminError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.LastAdmin;
}

/**
 * Tells if the provided error is a request refused for being asked too
 * often (429 RateLimit): a data export less than an hour after the last
 * one, an invitation resent too soon…
 *
 * @param error - The error to check.
 */
export function isRateLimitError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.RateLimit;
}

/**
 * Tells if the provided error is the instance's storage unavailable (503
 * NoStorage).
 *
 * @param error - The error to check.
 */
export function isNoStorageError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.NoStorage;
}

/**
 * Tells if the provided error says the project is archived: read-only
 * until it's unarchived.
 *
 * @param error - The error to check.
 */
export function isProjectArchivedError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.ProjectArchived
    );
}

/**
 * Tells if the provided error is a "conflict" service error.
 *
 * @param error - The error to check.
 */
export function isConflictError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.Conflict;
}

/**
 * Tells if the provided error is an "unparseable request" service error.
 *
 * @param error - The error to check.
 */
export function isUnparseableRequestError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.UnparseableRequest
    );
}

/**
 * Tells if the provided error is an "invalid request" service error.
 *
 * @param error - The error to check.
 */
export function isInvalidRequestError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) === ResterrorsErrorTypeEnum.InvalidRequest
    );
}

/**
 * Tells if the provided error is a "not found" service error.
 *
 * @param error - The error to check.
 */
export function isNotFoundError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.NotFound;
}

/**
 * Tells if the provided error is a document refused by its schema (422
 * InvalidDocumentContent).
 *
 * @param error - The error to check.
 */
export function isInvalidDocumentContentError(error: unknown): boolean {
    return (
        getServiceErrorCode(error) ===
        ResterrorsErrorTypeEnum.InvalidDocumentContent
    );
}

/**
 * Tells if the provided error is a PDF asked of an instance without a PDF
 * converter (501 NoPDF).
 *
 * @param error - The error to check.
 */
export function isNoPDFError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.NoPdf;
}

/**
 * Tells if the provided error is a feature the workspace's plan leaves
 * out (403 PlanLimit).
 *
 * @param error - The error to check.
 */
export function isPlanLimitError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.PlanLimit;
}

/**
 * Tells if the provided error is a limit of the workspace's plan reached
 * (403 PlanQuota).
 *
 * @param error - The error to check.
 */
export function isPlanQuotaError(error: unknown): boolean {
    return getServiceErrorCode(error) === ResterrorsErrorTypeEnum.PlanQuota;
}

/**
 * A download's error made readable: its body, a Blob when the file was
 * asked as one, read back as the service error it holds (in place). Any
 * other error is left as it is.
 *
 * @param error - The error to read.
 */
export async function readBlobError(error: unknown): Promise<unknown> {
    const response = (error as { response?: { data?: unknown } } | null)
        ?.response;
    const data = response?.data;
    if (!response || !(data instanceof Blob)) return error;
    try {
        response.data = JSON.parse(await data.text()) as unknown;
    } catch {
        // Not JSON: left as it was.
    }
    return error;
}

/**
 * Tells if the provided error is an authentication or authorization error
 * (bad authentication, a session refused in this workspace or without
 * its second factor, or forbidden). The 403s that keep the session
 * (`MfaEnrollmentRequired`, `RecentAuthRequired`) are not.
 *
 * @param error - The error to check.
 */
export function isAuthError(error: unknown): boolean {
    return (
        isBadAuthenticationError(error) ||
        isSessionWrongWorkspaceError(error) ||
        isEmailDomainNotAllowedError(error) ||
        isMfaRequiredError(error) ||
        isSignInMethodRevokedError(error) ||
        isSessionEndedError(error) ||
        isForbiddenError(error)
    );
}
