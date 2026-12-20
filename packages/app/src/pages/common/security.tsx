import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { PasswordSection } from '@busypeople/app/pages/common/password';
import { MoreSettingsSection } from '@busypeople/app/pages/common/preferences/more';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import useSecurityInBrowser from '@busypeople/app/platform/use-security-in-browser';
import { DateTime } from '@busypeople/lib/time/types';
import { LinkedAccounts } from '@busypeople/ui/components/linked-accounts';
import { SecondFactors } from '@busypeople/ui/components/second-factors';
import { SessionsList } from '@busypeople/ui/components/sessions-list';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ArrowLeft } from 'lucide-react';

/**
 * How the user signs in: how this session was opened; their password;
 * their second factors (authenticator apps, security keys), recovery codes
 * and trusted browsers; their sessions, to sign out; in a workspace, their accounts at social
 * providers; then their other settings pages. On the instance's account
 * page (no workspace, not an admin), it stands alone, with a way back.
 */
const SecurityPage = () => {
    const { __, locale } = useI18N();
    const { reload, session, user } = useAuth();
    const { workspace } = useWorkspace();
    // Off the workspace's address (the desktop app): keys and providers
    // are added in the system browser.
    const inBrowser = useSecurityInBrowser();
    // Alone on its page, without the app around it: on the instance's
    // account page, where the recovery mail may lead.
    const standalone = !workspace && !user?.instance_admin;
    useCompactPage({
        description: __('How you confirm it is you when you sign in.'),
        title: __('Security'),
    });
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-10', 'max-w-2xl', 'w-full')}
        >
            {standalone && (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <Link
                        className={cn(
                            'flex',
                            'gap-1',
                            'hover:underline',
                            'items-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        to="/"
                    >
                        <ArrowLeft className={cn('size-4')} />
                        {__('Back')}
                    </Link>
                    <h1
                        className={cn(
                            'font-semibold',
                            'text-xl',
                            'tracking-tight',
                        )}
                    >
                        {__('Security')}
                    </h1>
                </div>
            )}
            {session && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {session.method_name
                        ? __(
                              'Signed in with %s on %s.',
                              session.method_name,
                              DateTime.fromISO(session.authenticated_at)
                                  .setLocale(locale?.luxonCode ?? 'en-US')
                                  .toLocaleString(DateTime.DATETIME_MED),
                          )
                        : __(
                              'Signed in with your password on %s.',
                              DateTime.fromISO(session.authenticated_at)
                                  .setLocale(locale?.luxonCode ?? 'en-US')
                                  .toLocaleString(DateTime.DATETIME_MED),
                          )}
                </p>
            )}
            <PasswordSection />
            <PreferencesSection
                id="security"
                title={__('Two-step verification')}
            >
                {/* A first factor marks the session as having passed one. */}
                <SecondFactors
                    openInBrowser={inBrowser}
                    onEnrolled={() => void reload()}
                />
            </PreferencesSection>
            <PreferencesSection
                description={__(
                    'Where you are signed in, in every workspace. Sign out a device you don’t recognize.',
                )}
                id="sessions"
                title={__('Sessions')}
            >
                <SessionsList />
            </PreferencesSection>
            {/* Linking goes through the workspace's providers. */}
            {workspace && (
                <PreferencesSection
                    id="linked-accounts"
                    title={__('Linked accounts')}
                >
                    <LinkedAccounts
                        openInBrowser={inBrowser}
                        returnTo="/preferences/security"
                    />
                </PreferencesSection>
            )}
            {/* The other settings pages are a workspace's or an admin's. */}
            {!standalone && <MoreSettingsSection />}
        </div>
    );
};

export default SecurityPage;
