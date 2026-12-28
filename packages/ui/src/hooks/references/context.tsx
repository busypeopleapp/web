import React from 'react';

import type {
    IReference,
    ReferenceKind,
} from '@busypeople/lib/documents/references';
import type {
    DocumentsResolvedDocument,
    DocumentsResolvedEvent,
    DocumentsResolvedFile,
    DocumentsResolvedMessage,
    DocumentsResolvedFolder,
    DocumentsResolvedGroup,
    DocumentsResolvedMember,
    DocumentsResolvedProject,
    DocumentsResolvedTask,
} from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/references/default';

/** What the server says of an item, by kind. */
export interface IResolvedByKind {
    document: DocumentsResolvedDocument;
    event: DocumentsResolvedEvent;
    file: DocumentsResolvedFile;
    folder: DocumentsResolvedFolder;
    group: DocumentsResolvedGroup;
    member: DocumentsResolvedMember;
    message: DocumentsResolvedMessage;
    project: DocumentsResolvedProject;
    task: DocumentsResolvedTask;
}

/** A link the app renders (its router's), for an item's chip. */
export type ReferenceLinkComponent = React.ComponentType<{
    children: React.ReactNode;
    className?: string;
    href: string;
}>;

/** Where an item's chip leads; null: nowhere. */
export type ReferenceHref = <K extends ReferenceKind>(
    kind: K,
    id: string,
    value: IResolvedByKind[K],
) => null | string;

export interface IReferencesValue {
    /** References are resolved here (inside a `ReferencesProvider`). */
    active: boolean;
    /** What's known of an item; undefined until resolved. */
    get: <K extends ReferenceKind>(
        kind: K,
        id: string,
        occurrence?: null | string,
    ) => IResolvedByKind[K] | undefined;
    /**
     * The reader is outside the workspace: what's referred to is never
     * asked for, only said to be there (see `HiddenReferencesProvider`).
     */
    hidden: boolean;
    /** Where an item's chip leads. */
    href: ReferenceHref;
    /** The app's link, for chips. */
    linkComponent: null | ReferenceLinkComponent;
    /** Goes to a page of the app, from its path (see `pageOf`). */
    openPage: (path: string) => void;
    /** The path of a link to a page of the app; null: to another site. */
    pageOf: (href: string) => null | string;
    /** Resolves everything known again (the page came back in focus…). */
    refresh: () => void;
    /** Asks for these items: resolved together, shortly. */
    request: (refs: IReference[]) => void;
    /** Changes whenever something new is known. */
    version: number;
}

const ReferencesContext = React.createContext<IReferencesValue>(defaultValue);
ReferencesContext.displayName = '@busypeople/ui/references';

export default ReferencesContext;
