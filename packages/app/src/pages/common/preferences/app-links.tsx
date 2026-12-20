import React from 'react';

import type { AppLinksMode } from '@busypeople/app/open-in-app/app-links';
import { appLinks, setAppLinks } from '@busypeople/app/open-in-app/browser';
import {
    PreferencesHint,
    PreferencesItem,
    PreferencesSection,
} from '@busypeople/app/pages/common/preferences/section';
import usePlatform from '@busypeople/app/platform/use';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

type Choice = 'never' | AppLinksMode;

/**
 * What a workspace's page opened from outside does, the app installed
 * here: offer to open it in the app, open it there, or neither (the app
 * forgotten: offered again once it signs in through this browser).
 */
export function AppLinksSection() {
    const { __, __p } = useI18N();
    const { appDomain } = usePlatform();
    const [choice, setChoice] = React.useState<Choice>(
        () => appLinks() ?? 'never',
    );
    const options: { label: string; value: Choice }[] = [
        { label: __p('open links in the app', 'Ask'), value: 'ask' },
        { label: __p('open links in the app', 'Always'), value: 'always' },
        { label: __p('open links in the app', 'Never'), value: 'never' },
    ];
    return (
        <PreferencesSection
            description={__('The BusyPeople app installed on this device.')}
            id="app-links"
            title={__('BusyPeople app')}
        >
            <PreferencesItem title={__('Open links in the BusyPeople app')}>
                <ToggleGroup
                    aria-label={__('Open links in the BusyPeople app')}
                    className={cn('justify-start')}
                    type="single"
                    value={choice}
                    onValueChange={(v) => {
                        if (!v) return;
                        const next = v as Choice;
                        setAppLinks(appDomain, next === 'never' ? null : next);
                        setChoice(next);
                    }}
                >
                    {options.map((option) => (
                        <ToggleGroupItem
                            className={cn('px-3')}
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
                <PreferencesHint>
                    {__(
                        'Pages of your workspaces opened from a link, in this browser.',
                    )}
                </PreferencesHint>
            </PreferencesItem>
        </PreferencesSection>
    );
}
