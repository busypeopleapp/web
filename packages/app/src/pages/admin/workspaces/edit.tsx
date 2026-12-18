import { Navigate, useParams } from 'react-router';

/** The old address of a workspace: the list, that one open. */
const WorkspaceEdit = () => {
    const { id } = useParams<{ id: string }>();
    return (
        <Navigate
            replace
            to={`/instance/workspaces${id ? `?id=${encodeURIComponent(id)}` : ''}`}
        />
    );
};

export default WorkspaceEdit;
