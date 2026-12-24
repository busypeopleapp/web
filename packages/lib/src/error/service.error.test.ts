import {
    getServiceError,
    getServiceErrorCode,
    getRetryIn,
    getServiceErrorDetail,
    getMfaAttemptsLeft,
    getServiceErrorMessage,
    isAuthError,
    isBadAuthenticationError,
    isBadRequestError,
    isConflictError,
    isEmailDomainNotAllowedError,
    isMfaChallengeExpiredError,
    isMfaEnrollmentRequiredError,
    isMfaInvalidError,
    isMfaNotSetUpError,
    isMfaRequiredError,
    isMfaTooManyAttemptsError,
    isForbiddenError,
    isInvalidRequestError,
    isNoPDFError,
    isAccountNotActivatedError,
    isDirectoryUnavailableError,
    isPlanLimitError,
    isPlanQuotaError,
    isNotFoundError,
    isRecentAuthRequiredError,
    isSelfExcludedError,
    isServerError,
    isServiceError,
    getEndReason,
    isRangeNotSatisfiableError,
    isSessionEndedError,
    isSessionWrongWorkspaceError,
    isUnparseableRequestError,
    readBlobError,
} from '@busypeople/lib/error/service.error';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

function axiosError(data: unknown) {
    return { response: { data } };
}

function axiosErrorOfType(type: ResterrorsErrorTypeEnum) {
    return axiosError({ message: 'msg', type });
}

const badRequest = axiosError({
    message: 'Invalid%20email',
    type: ResterrorsErrorTypeEnum.BadRequest,
});

const notFound = axiosError({
    message: 'Resource%20not%20found',
    type: ResterrorsErrorTypeEnum.NotFound,
});

describe.concurrent('@busypeople/lib/error/service.error', () => {
    describe.concurrent('isServiceError()', () => {
        it.concurrent(
            'returns true for a valid axios service error',
            ({ expect }) => {
                expect(isServiceError(badRequest)).to.be.true;
            },
        );

        it.concurrent(
            'returns true for all valid error types',
            ({ expect }) => {
                for (const type of Object.values(ResterrorsErrorTypeEnum)) {
                    expect(isServiceError(axiosError({ message: 'msg', type })))
                        .to.be.true;
                }
            },
        );

        it.concurrent('returns false for null', ({ expect }) => {
            expect(isServiceError(null)).to.be.false;
        });

        it.concurrent('returns false for a plain string', ({ expect }) => {
            expect(isServiceError('error')).to.be.false;
        });

        it.concurrent('returns false for an Error instance', ({ expect }) => {
            expect(isServiceError(new Error('fail'))).to.be.false;
        });

        it.concurrent(
            'returns false when response is missing',
            ({ expect }) => {
                expect(isServiceError({ message: 'fail' })).to.be.false;
            },
        );

        it.concurrent(
            'returns false when response.data is missing',
            ({ expect }) => {
                expect(isServiceError({ response: {} })).to.be.false;
            },
        );

        it.concurrent(
            'returns false when data has invalid type',
            ({ expect }) => {
                expect(
                    isServiceError(
                        axiosError({ message: 'msg', type: 'Unknown' }),
                    ),
                ).to.be.false;
            },
        );

        it.concurrent(
            'returns false when data is missing message',
            ({ expect }) => {
                expect(
                    isServiceError(
                        axiosError({ type: ResterrorsErrorTypeEnum.Server }),
                    ),
                ).to.be.false;
            },
        );

        it.concurrent('returns false when data is a string', ({ expect }) => {
            expect(isServiceError(axiosError('not an object'))).to.be.false;
        });
    });

    describe.concurrent('getServiceError()', () => {
        it.concurrent(
            'extracts ResterrorsError from an axios error',
            ({ expect }) => {
                const result = getServiceError(badRequest);
                expect(result).toEqual({
                    message: 'Invalid%20email',
                    type: ResterrorsErrorTypeEnum.BadRequest,
                });
            },
        );

        it.concurrent('returns null for non-service errors', ({ expect }) => {
            expect(getServiceError(null)).to.be.null;
            expect(getServiceError('string')).to.be.null;
            expect(getServiceError(new Error('fail'))).to.be.null;
        });
    });

    describe.concurrent('getServiceErrorCode()', () => {
        it.concurrent('returns the error type enum', ({ expect }) => {
            expect(getServiceErrorCode(badRequest)).toBe(
                ResterrorsErrorTypeEnum.BadRequest,
            );
        });

        it.concurrent('returns null for non-service errors', ({ expect }) => {
            expect(getServiceErrorCode('string')).to.be.null;
        });
    });

    describe.concurrent('getServiceErrorMessage()', () => {
        it.concurrent('returns the decoded message', ({ expect }) => {
            expect(getServiceErrorMessage(badRequest)).toBe('Invalid email');
        });

        it.concurrent(
            'returns "Unknown error" for non-service errors',
            ({ expect }) => {
                expect(getServiceErrorMessage('string')).toBe('Unknown error');
            },
        );
    });

    describe.concurrent('getServiceErrorDetail()', () => {
        const rateLimit = (details?: string[]) =>
            axiosError({
                details,
                message: 'Too many requests',
                type: ResterrorsErrorTypeEnum.RateLimit,
            });

        it.concurrent(
            'returns the first detail, as a sentence',
            ({ expect }) => {
                expect(
                    getServiceErrorDetail(
                        rateLimit([
                            'an invitation can be sent once an hour: next one from December 23, 2026 at 4:12 PM',
                            'another detail',
                        ]),
                    ),
                ).toBe(
                    'An invitation can be sent once an hour: next one from December 23, 2026 at 4:12 PM',
                );
            },
        );

        it.concurrent('leaves out the empty details', ({ expect }) => {
            expect(getServiceErrorDetail(rateLimit(['', ' ', 'next']))).toBe(
                'Next',
            );
        });

        it.concurrent(
            'returns null without a detail, never the message',
            ({ expect }) => {
                expect(getServiceErrorDetail(rateLimit())).toBeNull();
                expect(getServiceErrorDetail(rateLimit([]))).toBeNull();
                expect(getServiceErrorDetail(rateLimit(['']))).toBeNull();
                expect(getServiceErrorDetail('string')).toBeNull();
            },
        );
    });

    describe.concurrent('isServerError()', () => {
        it.concurrent('returns true for a Server error', ({ expect }) => {
            expect(
                isServerError(axiosErrorOfType(ResterrorsErrorTypeEnum.Server)),
            ).to.be.true;
        });

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isServerError(badRequest)).to.be.false;
            expect(isServerError(null)).to.be.false;
        });
    });

    describe.concurrent('isBadRequestError()', () => {
        it.concurrent('returns true for a BadRequest error', ({ expect }) => {
            expect(isBadRequestError(badRequest)).to.be.true;
        });

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isBadRequestError(notFound)).to.be.false;
            expect(isBadRequestError(null)).to.be.false;
        });
    });

    describe.concurrent('isBadAuthenticationError()', () => {
        it.concurrent(
            'returns true for a BadAuthentication error',
            ({ expect }) => {
                expect(
                    isBadAuthenticationError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.BadAuthentication,
                        ),
                    ),
                ).to.be.true;
            },
        );

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isBadAuthenticationError(badRequest)).to.be.false;
            expect(isBadAuthenticationError(null)).to.be.false;
        });
    });

    describe.concurrent('isForbiddenError()', () => {
        it.concurrent('returns true for a Forbidden error', ({ expect }) => {
            expect(
                isForbiddenError(
                    axiosErrorOfType(ResterrorsErrorTypeEnum.Forbidden),
                ),
            ).to.be.true;
        });

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isForbiddenError(badRequest)).to.be.false;
            expect(isForbiddenError(null)).to.be.false;
        });
    });

    describe.concurrent('isConflictError()', () => {
        it.concurrent('returns true for a Conflict error', ({ expect }) => {
            expect(
                isConflictError(
                    axiosErrorOfType(ResterrorsErrorTypeEnum.Conflict),
                ),
            ).to.be.true;
        });

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isConflictError(badRequest)).to.be.false;
            expect(isConflictError(null)).to.be.false;
        });
    });

    describe.concurrent('isUnparseableRequestError()', () => {
        it.concurrent(
            'returns true for an UnparseableRequest error',
            ({ expect }) => {
                expect(
                    isUnparseableRequestError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.UnparseableRequest,
                        ),
                    ),
                ).to.be.true;
            },
        );

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isUnparseableRequestError(badRequest)).to.be.false;
            expect(isUnparseableRequestError(null)).to.be.false;
        });
    });

    describe.concurrent('isInvalidRequestError()', () => {
        it.concurrent(
            'returns true for an InvalidRequest error',
            ({ expect }) => {
                expect(
                    isInvalidRequestError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.InvalidRequest,
                        ),
                    ),
                ).to.be.true;
            },
        );

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isInvalidRequestError(badRequest)).to.be.false;
            expect(isInvalidRequestError(null)).to.be.false;
        });
    });

    describe.concurrent('isNotFoundError()', () => {
        it.concurrent('returns true for a NotFound error', ({ expect }) => {
            expect(isNotFoundError(notFound)).to.be.true;
        });

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isNotFoundError(badRequest)).to.be.false;
            expect(isNotFoundError(null)).to.be.false;
        });
    });

    describe.concurrent('isSessionWrongWorkspaceError()', () => {
        it.concurrent(
            'returns true for a SessionWrongWorkspace error only',
            ({ expect }) => {
                expect(
                    isSessionWrongWorkspaceError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.SessionWrongWorkspace,
                        ),
                    ),
                ).to.be.true;
                expect(isSessionWrongWorkspaceError(badRequest)).to.be.false;
                expect(isSessionWrongWorkspaceError(null)).to.be.false;
            },
        );
    });

    describe.concurrent('isEmailDomainNotAllowedError()', () => {
        it.concurrent(
            'returns true for an EmailDomainNotAllowed error only',
            ({ expect }) => {
                expect(
                    isEmailDomainNotAllowedError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.EmailDomainNotAllowed,
                        ),
                    ),
                ).to.be.true;
                expect(isEmailDomainNotAllowedError(badRequest)).to.be.false;
                expect(isEmailDomainNotAllowedError(null)).to.be.false;
            },
        );
    });

    describe.concurrent('isSelfExcludedError()', () => {
        it.concurrent(
            'returns true for a SelfExcluded error only',
            ({ expect }) => {
                expect(
                    isSelfExcludedError(
                        axiosErrorOfType(ResterrorsErrorTypeEnum.SelfExcluded),
                    ),
                ).to.be.true;
                expect(isSelfExcludedError(badRequest)).to.be.false;
                expect(isSelfExcludedError(null)).to.be.false;
            },
        );
    });

    describe.concurrent('second factor errors', () => {
        it.concurrent('each matches its own type only', ({ expect }) => {
            const checks: [(e: unknown) => boolean, ResterrorsErrorTypeEnum][] =
                [
                    [isMfaRequiredError, ResterrorsErrorTypeEnum.MfaRequired],
                    [isMfaInvalidError, ResterrorsErrorTypeEnum.MfaInvalid],
                    [
                        isMfaChallengeExpiredError,
                        ResterrorsErrorTypeEnum.MfaChallengeExpired,
                    ],
                    [
                        isMfaTooManyAttemptsError,
                        ResterrorsErrorTypeEnum.MfaTooManyAttempts,
                    ],
                    [
                        isMfaEnrollmentRequiredError,
                        ResterrorsErrorTypeEnum.MfaEnrollmentRequired,
                    ],
                    [
                        isRecentAuthRequiredError,
                        ResterrorsErrorTypeEnum.RecentAuthRequired,
                    ],
                    [isMfaNotSetUpError, ResterrorsErrorTypeEnum.MfaNotSetUp],
                ];
            for (const [check, type] of checks) {
                expect(check(axiosErrorOfType(type))).to.be.true;
                expect(check(badRequest)).to.be.false;
                expect(check(null)).to.be.false;
            }
        });

        it.concurrent('reads the attempts left', ({ expect }) => {
            expect(
                getMfaAttemptsLeft(
                    axiosError({
                        data: { attempts_left: 3 },
                        message: 'msg',
                        type: ResterrorsErrorTypeEnum.MfaInvalid,
                    }),
                ),
            ).toBe(3);
            expect(getMfaAttemptsLeft(badRequest)).toBeNull();
        });

        it.concurrent('reads the wait before trying again', ({ expect }) => {
            const type = ResterrorsErrorTypeEnum.RateLimit;
            const retryIn = (retry_in: number) =>
                getRetryIn(
                    axiosError({ data: { retry_in }, message: 'msg', type }),
                );
            expect(retryIn(90)).toBe(90);
            expect(retryIn(0)).toBe(0);
            expect(getRetryIn(axiosErrorOfType(type))).toBeNull();
        });

        it.concurrent(
            'clears the session on MfaRequired, not on the 403s that keep it',
            ({ expect }) => {
                expect(
                    isAuthError(
                        axiosErrorOfType(ResterrorsErrorTypeEnum.MfaRequired),
                    ),
                ).to.be.true;
                expect(
                    isAuthError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.MfaEnrollmentRequired,
                        ),
                    ),
                ).to.be.false;
                expect(
                    isAuthError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.RecentAuthRequired,
                        ),
                    ),
                ).to.be.false;
            },
        );
    });

    describe.concurrent('isAuthError()', () => {
        it.concurrent(
            'returns true for a BadAuthentication error',
            ({ expect }) => {
                expect(
                    isAuthError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.BadAuthentication,
                        ),
                    ),
                ).to.be.true;
            },
        );

        it.concurrent(
            'returns true for a session refused in this workspace',
            ({ expect }) => {
                expect(
                    isAuthError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.SessionWrongWorkspace,
                        ),
                    ),
                ).to.be.true;
                expect(
                    isAuthError(
                        axiosErrorOfType(
                            ResterrorsErrorTypeEnum.EmailDomainNotAllowed,
                        ),
                    ),
                ).to.be.true;
            },
        );

        it.concurrent('returns true for a Forbidden error', ({ expect }) => {
            expect(
                isAuthError(
                    axiosErrorOfType(ResterrorsErrorTypeEnum.Forbidden),
                ),
            ).to.be.true;
        });

        it.concurrent('returns false for other error types', ({ expect }) => {
            expect(isAuthError(badRequest)).to.be.false;
            expect(isAuthError(notFound)).to.be.false;
            expect(isAuthError(null)).to.be.false;
        });
    });

    describe.concurrent('isNoPDFError()', () => {
        it.concurrent('returns true for a NoPDF error only', ({ expect }) => {
            expect(
                isNoPDFError(axiosErrorOfType(ResterrorsErrorTypeEnum.NoPdf)),
            ).to.be.true;
            expect(isNoPDFError(notFound)).to.be.false;
        });
    });

    describe.concurrent('isPlanLimitError() and isPlanQuotaError()', () => {
        it.concurrent('tell the two apart', ({ expect }) => {
            const limit = axiosErrorOfType(ResterrorsErrorTypeEnum.PlanLimit);
            const quota = axiosErrorOfType(ResterrorsErrorTypeEnum.PlanQuota);
            expect(isPlanLimitError(limit)).to.be.true;
            expect(isPlanLimitError(quota)).to.be.false;
            expect(isPlanQuotaError(quota)).to.be.true;
            expect(isPlanQuotaError(notFound)).to.be.false;
        });
    });

    describe.concurrent('isAccountNotActivatedError()', () => {
        it.concurrent('tells an invitation not accepted yet', ({ expect }) => {
            expect(
                isAccountNotActivatedError(
                    axiosErrorOfType(
                        ResterrorsErrorTypeEnum.AccountNotActivated,
                    ),
                ),
            ).to.be.true;
            expect(isAccountNotActivatedError(notFound)).to.be.false;
        });
    });

    describe.concurrent('isDirectoryUnavailableError()', () => {
        it.concurrent('tells a directory out of reach', ({ expect }) => {
            expect(
                isDirectoryUnavailableError(
                    axiosErrorOfType(
                        ResterrorsErrorTypeEnum.DirectoryUnavailable,
                    ),
                ),
            ).to.be.true;
            expect(isDirectoryUnavailableError(notFound)).to.be.false;
        });
    });

    describe.concurrent('readBlobError()', () => {
        it.concurrent(
            'reads a Blob body back as the service error it holds',
            async ({ expect }) => {
                const error = axiosError(
                    new Blob(
                        [JSON.stringify({ message: 'no', type: 'NoPDF' })],
                        { type: 'application/json' },
                    ),
                );
                await readBlobError(error);
                expect(isNoPDFError(error)).to.be.true;
            },
        );

        it.concurrent(
            'leaves other errors and bodies as they are',
            async ({ expect }) => {
                expect(await readBlobError(null)).to.equal(null);
                const error = axiosError(new Blob(['not json']));
                await readBlobError(error);
                expect(error.response.data).to.be.instanceOf(Blob);
            },
        );
    });

    describe.concurrent('isSessionEndedError() and getEndReason()', () => {
        const ended = axiosError({
            data: { end_reason: 'ended_elsewhere' },
            message: 'msg',
            type: ResterrorsErrorTypeEnum.SessionEnded,
        });

        it.concurrent('reads the end reason', ({ expect }) => {
            expect(isSessionEndedError(ended)).to.be.true;
            expect(getEndReason(ended)).toBe('ended_elsewhere');
            // A session ended is refused: it is cleared.
            expect(isAuthError(ended)).to.be.true;
        });

        it.concurrent('is null for other errors', ({ expect }) => {
            const bad = axiosErrorOfType(
                ResterrorsErrorTypeEnum.BadAuthentication,
            );
            expect(isSessionEndedError(bad)).to.be.false;
            expect(getEndReason(bad)).toBeNull();
        });
    });

    describe.concurrent('isRangeNotSatisfiableError()', () => {
        it.concurrent('tells a page past the end', ({ expect }) => {
            expect(
                isRangeNotSatisfiableError(
                    axiosErrorOfType(
                        ResterrorsErrorTypeEnum.RangeNotSatisfiable,
                    ),
                ),
            ).to.be.true;
            expect(isRangeNotSatisfiableError(notFound)).to.be.false;
        });
    });
});
