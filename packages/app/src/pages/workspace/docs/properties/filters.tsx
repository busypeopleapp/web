import { useStatusLabel } from '@busypeople/app/pages/workspace/docs/properties/labels';
import type { useDocumentFilters } from '@busypeople/app/pages/workspace/docs/properties/use-filters';
import { DOCUMENT_STATUSES } from '@busypeople/lib/documents/properties';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { Button } from '@busypeople/ui/components/button';
import { LabelFilter } from '@busypeople/ui/components/label-filter';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { User } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { UserCheck, X } from 'lucide-react';

/** "Any": the select's value for no filter (a select can't hold ''). */
const ANY = 'any';

type Filters = ReturnType<typeof useDocumentFilters>;

/** The reviewer filter: anyone, the user, or a member picked. */
function ReviewerFilter({
    onChange,
    value,
}: {
    onChange: (reviewer: null | string) => void;
    value: null | string;
}) {
    const { __, __p } = useI18N();
    const { user } = useAuth();
    const { workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    className={cn(
                        'font-normal',
                        !value && 'text-muted-foreground',
                    )}
                    size="sm"
                    variant="outline"
                >
                    <UserCheck className={cn('size-4')} />
                    {value ? (
                        value === user?.id ? (
                            __('Reviewed by me')
                        ) : (
                            <User
                                api={workspacesApi}
                                className={cn('max-w-32', 'truncate')}
                                id={value}
                                workspaceId={workspaceId}
                            />
                        )
                    ) : (
                        __('Any reviewer')
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('space-y-2', 'w-72')}>
                <div className={cn('flex', 'gap-1')}>
                    <Button
                        disabled={!user?.id}
                        size="sm"
                        variant={value === user?.id ? 'secondary' : 'ghost'}
                        onClick={() => onChange(user?.id ?? null)}
                    >
                        {__p('reviewer-filter', 'Me')}
                    </Button>
                    <Button
                        size="sm"
                        variant={value ? 'ghost' : 'secondary'}
                        onClick={() => onChange(null)}
                    >
                        {__p('reviewer-filter', 'Anyone')}
                    </Button>
                </div>
                <WorkspaceUserPicker
                    placeholder={__('Find a reviewer…')}
                    onPicked={(member) => onChange(member.user_id)}
                />
            </PopoverContent>
        </Popover>
    );
}

/** The filters' controls: a status, a reviewer, labels, and clearing them. */
export function DocumentFilterBar({
    categories,
    filters: { active, clear, filters, set },
}: {
    /** The page label categories, to filter on. */
    categories: ILabelCategoryValues[];
    filters: Filters;
}) {
    const { __, __p } = useI18N();
    const statusLabel = useStatusLabel();
    return (
        <div
            aria-label={__('Filter pages')}
            className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
            data-slot="docs-filters"
            role="group"
        >
            <Select
                value={filters.status ?? ANY}
                onValueChange={(v) => set('status', v === ANY ? null : v)}
            >
                <SelectTrigger
                    aria-label={__p('document-property', 'Status')}
                    className={cn('h-8', 'w-40')}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={ANY}>{__('Any status')}</SelectItem>
                    {DOCUMENT_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                            {statusLabel(status)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <ReviewerFilter
                value={filters.reviewer}
                onChange={(reviewer) => set('reviewer', reviewer)}
            />
            {(categories.length > 0 || !!filters.labels) && (
                <LabelFilter
                    categories={categories}
                    className={cn('basis-full')}
                    value={filters.labels ?? ''}
                    onChange={(expression) => set('labels', expression || null)}
                />
            )}
            {active && (
                <Button size="sm" variant="ghost" onClick={clear}>
                    <X className={cn('size-4')} />
                    {__('Clear filters')}
                </Button>
            )}
        </div>
    );
}
