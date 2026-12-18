import { ProjectLabelsCard } from '@busypeople/app/pages/workspace/projects/labels/settings';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectRole } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * A project's labels, on their own page: its admins manage the categories
 * and values (unless the project is archived), the other members read them.
 */
const ProjectLabels = () => {
    const { __, __p } = useI18N();
    const { project, projectId } = useCurrentProject();
    const role = useProjectRole(projectId);
    const canManage = role === 'admin' && !project.archived_at;

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs({ label: __p('labels', 'Labels') }),
        description: __('The categories and values tasks are labelled with.'),
        title: __p('labels', 'Labels'),
    });

    return (
        <div
            className={cn('max-w-4xl', 'w-full')}
            data-slot="project-labels-page"
        >
            <ProjectLabelsCard canManage={canManage} />
        </div>
    );
};

export default ProjectLabels;
