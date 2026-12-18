import { Navigate } from 'react-router';

/** The old address of the workspace creation: the list, a new one open. */
const CreateWorkspace = () => (
    <Navigate replace to="/instance/workspaces?id=new" />
);

export default CreateWorkspace;
