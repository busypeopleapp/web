import { DocsHeader } from '@busypeople/app/pages/workspace/docs/header';
import { WorkspaceLabelsCard } from '@busypeople/app/pages/workspace/docs/properties/label-settings';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The workspace's page labels, on their own page: workspace admins manage
 * the categories and values, the other members read them.
 */
const DocsLabels = () => {
    const { __p } = useI18N();
    useDashboardPage({ bare: true, title: __p('labels', 'Page labels') });

    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col')}
            data-slot="docs-labels"
        >
            <DocsHeader breadcrumb={[{ label: __p('labels', 'Labels') }]} />
            <section
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-4',
                    'max-w-4xl',
                    'md:px-10',
                    'px-4',
                    'py-8',
                    'w-full',
                )}
            >
                <WorkspaceLabelsCard />
            </section>
        </div>
    );
};

export default DocsLabels;
