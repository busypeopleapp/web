import React from 'react';

import { openInAppURL } from '@busypeople/app/open-in-app/app-links';
import { appLinks, setAppLinks } from '@busypeople/app/open-in-app/browser';
import usePlatform from '@busypeople/app/platform/use';
import { OpenInAppBanner } from '@busypeople/ui/components/open-in-app-banner';
import { OpenedInApp } from '@busypeople/ui/components/opened-in-app';
import { isDesktop } from '@busypeople/ui/lib/desktop';

/** "Not now", for this tab's session. */
const NOT_NOW_KEY = 'busypeople-open-in-app-not-now';

/**
 * Whether the page was loaded from outside (a link, the address typed):
 * not reloaded, nor come back to.
 */
function loadedFromOutside(): boolean {
    const [entry] = performance.getEntriesByType(
        'navigation',
    ) as PerformanceNavigationTiming[];
    return !entry || entry.type === 'navigate';
}

/**
 * The offer was made in this page load (or had nothing to offer): in-app
 * navigation never offers again, nor hands the page to the app twice.
 */
let settled = false;

/** Whether "Not now" was said in this tab. */
function saidNotNow(): boolean {
    try {
        return sessionStorage.getItem(NOT_NOW_KEY) === '1';
    } catch {
        return false;
    }
}

/**
 * - `offer`: the banner, with its three choices;
 * - `tap`: "Always" chosen, on a phone or tablet, whose browser opens an
 *   app on a tap only: the banner with its one button;
 * - `opened`: handed to the app, the page saying so.
 */
type Step = 'offer' | 'opened' | 'tap' | null;

/**
 * Offers to open a workspace's page in the BusyPeople app, in a browser
 * that knows it is installed on this device (an app signed in through it),
 * when the page was loaded from outside: `banner` atop the page, and
 * `opened` in its place once handed to the app. "Always" goes there at
 * once, but on a phone or tablet (one tap still). Never inside the apps.
 */
export function useOpenInAppOffer(): {
    banner: React.ReactNode;
    opened: React.ReactNode;
} {
    const { appDomain, host, kind } = usePlatform();
    const [step, setStep] = React.useState<Step>(() => {
        if (kind !== 'web' || host.kind !== 'workspace') return null;
        const mode = appLinks();
        if (settled || !mode || !loadedFromOutside() || saidNotNow()) {
            return null;
        }
        if (mode === 'ask') return 'offer';
        return isDesktop() ? 'opened' : 'tap';
    });

    const open = React.useCallback(() => {
        window.location.assign(openInAppURL(window.location.href));
        setStep('opened');
    }, []);

    // Decided for this page load; "always", on a computer: to the app at
    // once.
    const [openAtOnce] = React.useState(step === 'opened');
    React.useEffect(() => {
        if (settled) return;
        settled = true;
        if (openAtOnce) open();
    }, [open, openAtOnce]);

    const notNow = React.useCallback(() => {
        try {
            sessionStorage.setItem(NOT_NOW_KEY, '1');
        } catch {
            // Offered again on the next page loaded from outside.
        }
        setStep(null);
    }, []);

    const always = React.useCallback(() => {
        setAppLinks(appDomain, 'always');
        open();
    }, [appDomain, open]);

    const forget = React.useCallback(() => {
        setAppLinks(appDomain, null);
        setStep(null);
    }, [appDomain]);

    return {
        banner:
            step === 'offer' || step === 'tap' ? (
                <OpenInAppBanner
                    onAlways={step === 'offer' ? always : undefined}
                    onNotNow={notNow}
                    onOpen={open}
                />
            ) : null,
        opened:
            step === 'opened' ? (
                <OpenedInApp
                    onContinue={() => setStep(null)}
                    onForget={forget}
                />
            ) : null,
    };
}
