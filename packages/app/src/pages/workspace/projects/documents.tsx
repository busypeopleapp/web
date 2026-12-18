import { Navigate } from 'react-router';

import { folderPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectFolder } from '@busypeople/app/pages/workspace/projects/use-project-folder';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The project's former Documents tab: its folder in Documents, or its
 * overview (which lists its documents) when there's no folder.
 */
const ProjectDocuments = () => {
    const { projectId, slug } = useCurrentProject();
    const folder = useProjectFolder(projectId);
    if (folder.data) {
        return <Navigate replace to={folderPath(folder.data.id)} />;
    }
    if (folder.loading) {
        return <Skeleton className={cn('h-24', 'w-full')} />;
    }
    return <Navigate replace to={projectPath(slug)} />;
};

export default ProjectDocuments;
