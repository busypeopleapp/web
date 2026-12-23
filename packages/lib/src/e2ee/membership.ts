import { equalBytes } from '@busypeople/lib/e2ee/bytes';
import {
    type IGroupMember,
    keyPackageDevice,
    readKeyPackage,
} from '@busypeople/lib/e2ee/group';

import type { KeyPackage } from 'ts-mls';

/** A device that should be in a chat's group: trusted, of a member. */
export interface IWantedDevice {
    deviceId: string;
    deviceKey: Uint8Array;
    userId: string;
}

/** What a commit must change for the group to match the chat. */
export interface IMembershipPlan {
    add: IWantedDevice[];
    /** Leaves to remove. */
    remove: number[];
}

/**
 * Compares the group with the devices that should be in it (the trusted
 * devices of the chat's members, pending or not): devices missing are
 * added, leaves of anyone or anything else (a member who left, a revoked
 * device, an identity replaced) removed.
 */
export function planMembership(
    current: IGroupMember[],
    wanted: IWantedDevice[],
): IMembershipPlan {
    const same = (
        a: { deviceKey: Uint8Array; userId: string },
        b: { deviceKey: Uint8Array; userId: string },
    ) => a.userId === b.userId && equalBytes(a.deviceKey, b.deviceKey);
    return {
        add: wanted.filter((w) => !current.some((c) => same(c, w))),
        remove: current
            .filter((c) => !wanted.some((w) => same(c, w)))
            .map((c) => c.leaf),
    };
}

/** The users whose devices in the group changed from one state to another. */
export function changedUsers(
    before: IGroupMember[],
    after: IGroupMember[],
): Set<string> {
    const missing = (from: IGroupMember[], to: IGroupMember[]) =>
        from.filter(
            (a) =>
                !to.some(
                    (b) =>
                        a.userId === b.userId &&
                        equalBytes(a.deviceKey, b.deviceKey),
                ),
        );
    return new Set(
        [...missing(before, after), ...missing(after, before)].map(
            (m) => m.userId,
        ),
    );
}

/**
 * The claimed key packages to use: one per device to add, each signed by
 * that very device (the server could otherwise hand out a package of a
 * device the user never signed).
 */
export function pickKeyPackages(
    add: IWantedDevice[],
    claimed: { device: string; key_package: string; user: string }[],
): { device: IWantedDevice; keyPackage: KeyPackage }[] {
    const picked: { device: IWantedDevice; keyPackage: KeyPackage }[] = [];
    for (const device of add) {
        const offer = claimed.find(
            (c) => c.device === device.deviceId && c.user === device.userId,
        );
        if (!offer) continue;
        let keyPackage: KeyPackage;
        try {
            keyPackage = readKeyPackage(offer.key_package);
        } catch {
            continue;
        }
        const owner = keyPackageDevice(keyPackage);
        if (
            owner?.userId !== device.userId ||
            !equalBytes(owner.deviceKey, device.deviceKey)
        ) {
            continue;
        }
        picked.push({ device, keyPackage });
    }
    return picked;
}
