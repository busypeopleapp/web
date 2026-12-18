import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { MCPSettingLink } from '@busypeople/app/pages/common/mcp-setting-link';
import { MoreSettingsSection } from '@busypeople/app/pages/common/preferences/more';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import { ConnectedApps } from '@busypeople/ui/components/connected-apps';
import { MCPAccess } from '@busypeople/ui/components/mcp-access';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The AI apps the user connected to this workspace (MCP), and how to
 * connect one; then their other settings pages.
 */
const ConnectedAppsPage = () => {
    const { __ } = useI18N();
    const { mcpAvailable, mcpEnabled } = useWorkspaceSettings();
    // The server's rule: an admin by membership.
    const admin = useIsWorkspaceAdmin({ instanceAdmins: false });
    useCompactPage({
        description: __(
            'The AI apps you allowed to read and act on this workspace for you.',
        ),
        title: __('Connected apps'),
    });
    return (
        <div className={cn('flex', 'flex-col', 'gap-10')}>
            <PreferencesSection
                id="connected-apps"
                title={__('Connected apps')}
            >
                <ConnectedApps
                    linkComponent={RouterLink}
                    mcpAccess={
                        <MCPAccess
                            admin={admin}
                            available={mcpAvailable}
                            enabled={mcpEnabled}
                            settingsLink={<MCPSettingLink />}
                        />
                    }
                />
            </PreferencesSection>
            <MoreSettingsSection />
        </div>
    );
};

export default ConnectedAppsPage;
