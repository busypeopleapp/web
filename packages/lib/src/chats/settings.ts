/** A workspace setting, as `GET /workspaces/settings` lists it. */
export interface IWorkspaceSetting {
    key: string;
    kind: string;
    value: string;
}

/** The chat limits and switches of a workspace. */
export interface IChatSettings {
    /** Custom call backgrounds: uploaded and shared by the members. */
    callCustomBackgrounds: boolean;
    /** People per call. */
    callMaxParticipants: number;
    /**
     * Chats are on (the setting, and the plan's `chats` feature): off,
     * every chat route answers 403, and nothing comes back but on again.
     */
    enabled: boolean;
    /** Months of events that catch-up can return. */
    eventsRetentionMonths: number;
    /** Largest group, creator included. */
    groupMaxMembers: number;
    /** Attachments per message. */
    messageMaxFiles: number;
    /** Characters per message body. */
    messageMaxLength: number;
    /** Private chats allowed; off, existing ones are read-only. */
    privateEnabled: boolean;
    /** Minimum strength of a backup's master password, in bits. */
    privateMasterPasswordMinEntropyBits: number;
    /** Backups can restore this workspace's private chats. */
    privateRecoveryEnabled: boolean;
}

/** The server's defaults, used until the settings are read. */
export const DEFAULT_CHAT_SETTINGS: Readonly<IChatSettings> = {
    callCustomBackgrounds: true,
    callMaxParticipants: 25,
    // On, as on the server: until read, chats work as before.
    enabled: true,
    eventsRetentionMonths: 3,
    groupMaxMembers: 10,
    messageMaxFiles: 10,
    messageMaxLength: 4000,
    privateEnabled: true,
    privateMasterPasswordMinEntropyBits: 75,
    privateRecoveryEnabled: true,
};

const KEYS: Record<keyof IChatSettings, string> = {
    callCustomBackgrounds: 'chats.call.custom_backgrounds',
    callMaxParticipants: 'chats.call.max_participants',
    enabled: 'chats.enabled',
    eventsRetentionMonths: 'chats.events.retention_months',
    groupMaxMembers: 'chats.group.max_members',
    messageMaxFiles: 'chats.message.max_files',
    messageMaxLength: 'chats.message.max_length',
    privateEnabled: 'chats.private.enabled',
    privateMasterPasswordMinEntropyBits:
        'chats.private.master_password_min_entropy_bits',
    privateRecoveryEnabled: 'chats.private.recovery_enabled',
};

/**
 * Reads the chat settings from a workspace's settings. A missing or
 * unreadable value keeps its default.
 */
export function parseChatSettings(list: IWorkspaceSetting[]): IChatSettings {
    const byKey = new Map(list.map((s) => [s.key, s.value]));
    const settings = { ...DEFAULT_CHAT_SETTINGS };
    for (const [name, key] of Object.entries(KEYS) as [
        keyof IChatSettings,
        string,
    ][]) {
        const raw = byKey.get(key)?.trim();
        if (raw === undefined) continue;
        if (typeof DEFAULT_CHAT_SETTINGS[name] === 'boolean') {
            if (raw === 'true' || raw === 'false') {
                (settings[name] as boolean) = raw === 'true';
            }
        } else if (/^\d+$/.test(raw)) {
            (settings[name] as number) = Number(raw);
        }
    }
    return settings;
}
