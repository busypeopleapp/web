import { KanbanView } from '@busypeople/app/pages/workspace/projects/kanban/view';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * General board tab of the project page: not archived top-level tasks of
 * everyone, with a Todo column for tasks without a status, one column per
 * project status in workflow order, and a Completed column last.
 *
 * Dragging a card reorders its column or moves it to another column. While
 * dragging, allowed columns are highlighted and the others refuse the drop:
 * Todo and Completed are always allowed, other statuses follow the status
 * graph. Dropping a card in Completed completes the task; dragging it out
 * reopens it.
 */
const ProjectKanban = () => {
    const { projectId: id } = useCurrentProject();
    const { workspace } = useWorkspace();

    if (!workspace) {
        return null;
    }
    return <KanbanView projectId={id} workspaceId={workspace.id} />;
};

export default ProjectKanban;
