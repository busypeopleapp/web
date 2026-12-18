/**
 * Why a camera or microphone can't be used, from its `getUserMedia` error:
 * - `denied`: refused, by the browser or the system's privacy settings;
 * - `missing`: there is none (or none that fits);
 * - `busy`: it is there but can't start: another app holds it, it is
 *   stuck after the computer slept, its driver failed.
 */
export type DeviceProblem = 'busy' | 'denied' | 'missing';

/** Each device's problem, if it has one. */
export interface IDeviceProblems {
    camera: DeviceProblem | null;
    microphone: DeviceProblem | null;
}

/** Neither the camera nor the microphone has a problem. */
export const NO_DEVICE_PROBLEMS: IDeviceProblems = {
    camera: null,
    microphone: null,
};

/**
 * A `getUserMedia` error's problem. Errors not named here (`AbortError`, a
 * browser's own) are `busy`: the device couldn't start, which is more
 * likely than none being there.
 */
export function deviceProblemOf(err: unknown): DeviceProblem {
    const name = (err as { name?: unknown } | null)?.name;
    switch (name) {
        case 'NotAllowedError':
        case 'SecurityError':
            return 'denied';
        case 'NotFoundError':
        case 'OverconstrainedError':
            return 'missing';
        default:
            return 'busy';
    }
}
