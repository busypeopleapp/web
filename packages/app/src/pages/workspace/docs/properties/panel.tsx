import { type ReactNode, useEffect, useState } from 'react';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { useDocsActions } from '@busypeople/app/pages/workspace/docs/actions-context';
import {
    ReviewersField,
    ReviewField,
    StatusField,
} from '@busypeople/app/pages/workspace/docs/properties/fields';
import { useDocumentLabels } from '@busypeople/app/pages/workspace/docs/properties/use-labels';
import {
    type DocumentStatus,
    isDocumentStatus,
} from '@busypeople/lib/documents/properties';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isBadRequestError,
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { itemLabelsOf } from '@busypeople/lib/labels/items';
import type {
    DocumentsPropertiesOutput,
    DocumentsPutPropertiesInput,
} from '@busypeople/server/client/api';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { LabelFields } from '@busypeople/ui/components/label-fields';
import { LabelPicker } from '@busypeople/ui/components/label-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

/** What the bar edits: all of it is sent on each change. */
interface IProperties {
    /** Label value ids. */
    labels: string[];
    review_date: null | string;
    reviewers: string[];
    status: DocumentStatus | null;
}

function fromOutput(output: DocumentsPropertiesOutput): IProperties {
    return {
        labels: output.labels?.map((l) => l.id) ?? [],
        review_date: output.review_date ?? null,
        reviewers: output.reviewers,
        status: isDocumentStatus(output.status) ? output.status : null,
    };
}

function toInput(value: IProperties): DocumentsPutPropertiesInput {
    return {
        review_date: value.review_date,
        reviewers: value.reviewers,
        ...(value.status ? { status: value.status } : {}),
        labels: value.labels,
    };
}

/**
 * A page's properties, in its details panel: its status, labels, review date
 * and reviewers, each labelled. Those who can edit the page change them, each change saved at
 * once; others see those set. Read again when someone changes them.
 */
export function PropertiesPanel({
    canEdit,
    documentId,
    version,
}: {
    canEdit: boolean;
    documentId: string;
    /** Bumped on the page's live changes: read them again. */
    version: number;
}) {
    const { __, __p } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { categories, reload: reloadLabels } = useDocumentLabels();
    const { manageLabels } = useDocsActions();
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    // What was just saved, shown until the server's reads it back.
    const [saved, setSaved] = useState<IProperties | null>(null);
    const workspaceId = workspace?.id ?? '';
    const logger = getLogger(
        '@busypeople/app/pages/workspace/docs/properties/bar',
    );

    const query = useAPIQuery(
        () => api.documentsDocumentIdPropertiesGet(workspaceId, documentId),
        [api, documentId, workspaceId, /* effect dep */ version],
        '@busypeople/app/pages/workspace/docs/properties/bar:properties',
    );
    useEffect(() => {
        setSaved(null);
    }, [/* effect dep */ query.data]);

    if (query.error || !query.data) return null;
    const labelCategories = categories ?? [];
    const value = saved ?? fromOutput(query.data);

    const save = async (change: Partial<IProperties>) => {
        const next = { ...value, ...change };
        setSaved(next);
        try {
            const res = await api.documentsDocumentIdPropertiesPut(
                workspaceId,
                documentId,
                toInput(next),
            );
            setSaved(fromOutput(res.data));
        } catch (err) {
            logger.debug('failed to save the properties', {
                documentId,
                ...describeError(err),
            });
            setSaved(null);
            toast.error(
                isConflictError(err)
                    ? __('A page in the trash can’t be changed.')
                    : isNotFoundError(err)
                      ? __(
                            'A label no longer exists. The labels were reloaded.',
                        )
                      : isBadRequestError(err)
                        ? __('Reviewers must be active members.')
                        : __('The properties could not be saved.'),
            );
            if (isNotFoundError(err)) reloadLabels();
        }
    };

    const empty = {
        labels: !value.labels.length,
        review_date: !value.review_date,
        reviewers: !value.reviewers.length,
        status: !value.status,
    };
    /** A labelled property; left out when empty and not editable. */
    const row = (label: string, shown: boolean, field: ReactNode) =>
        shown && (
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span
                    className={cn(
                        'font-medium',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {label}
                </span>
                <div className={cn('flex', 'items-center', 'min-h-7')}>
                    {field}
                </div>
            </div>
        );

    return (
        <div
            aria-label={__('Page properties')}
            className={cn('flex', 'flex-col', 'gap-4')}
            data-slot="document-properties"
            role="group"
        >
            {row(
                __p('document-property', 'Status'),
                canEdit || !empty.status,
                <StatusField
                    canEdit={canEdit}
                    value={value.status}
                    onChange={(status) => void save({ status })}
                />,
            )}
            {canEdit && labelCategories.length > 0 ? (
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <LabelFields
                        canEdit
                        categories={labelCategories}
                        labels={itemLabelsOf(value.labels, labelCategories)}
                        onChange={(labels) => void save({ labels })}
                    />
                    <div>
                        <LabelPicker
                            categories={labelCategories}
                            labels={itemLabelsOf(value.labels, labelCategories)}
                            onChange={(labels) => void save({ labels })}
                            onManage={isAdmin ? manageLabels : undefined}
                        />
                    </div>
                </div>
            ) : (
                row(
                    __p('labels', 'Labels'),
                    !empty.labels,
                    <LabelChips labels={query.data.labels ?? []} />,
                )
            )}
            {row(
                __p('document-property', 'Review'),
                canEdit || !empty.review_date,
                <ReviewField
                    canEdit={canEdit}
                    value={value.review_date}
                    onChange={(review_date) => void save({ review_date })}
                />,
            )}
            {row(
                __p('document-property', 'Reviewers'),
                canEdit || !empty.reviewers,
                <ReviewersField
                    canEdit={canEdit}
                    value={value.reviewers}
                    onChange={(reviewers) => void save({ reviewers })}
                />,
            )}
        </div>
    );
}
