import React from 'react';

import defaultValue from '@busypeople/ui/hooks/e2ee-backup/default';

/**
 * The user's key backup, from this browser:
 * - `loading`: being read;
 * - `unavailable`: encryption isn't set up here;
 * - `restorable`: it isn't, and a backup exists to restore it from;
 * - `none`: no backup yet;
 * - `locked`: a backup exists, but this browser doesn't hold its key
 *   (another device made it): unlock it to back up this one too;
 * - `ready`: this browser backs up what it learns;
 * - `error`: it couldn't be read.
 */
export type BackupStatus =
    | 'error'
    | 'loading'
    | 'locked'
    | 'none'
    | 'ready'
    | 'restorable'
    | 'unavailable';

/** The master password or the recovery key, to open the backup. */
export type BackupSecret = { password: string } | { recovery: string };

export interface IBackupValue {
    /** Changes the master password (the backup itself stays). */
    changePassword: (password: string) => Promise<void>;
    /**
     * Why a master password can't be used (too weak for the workspaces'
     * policy, or too common); `null` if it can. Checked here: the server
     * never sees it.
     */
    checkPassword: (password: string) => Promise<null | string>;
    /** Notes a chat whose read keys changed, to back them up soon. */
    queue: (chatId: string) => void;
    /** Deletes the backup. */
    remove: () => Promise<void>;
    /**
     * Restores this browser from the backup (it has no keys): registers it
     * with the identity, imports the read keys.
     */
    restore: (secret: BackupSecret, deviceName: string) => Promise<void>;
    /**
     * Sets a backup up, or replaces it (a new recovery key, a new backup
     * key, everything uploaded again): the recovery key's text, shown once.
     */
    setUp: (password: string) => Promise<string>;
    status: BackupStatus;
    /** Opens the backup on this browser, to back up its keys too. */
    unlock: (secret: BackupSecret) => Promise<void>;
    /**
     * Workspaces that kept their private chats out of the last restore
     * (`chats.private.recovery_enabled` off): their history stays unread.
     */
    withheld: string[];
}

const BackupContext = React.createContext<IBackupValue>(defaultValue);
BackupContext.displayName = '@busypeople/ui/e2ee-backup';

export default BackupContext;
