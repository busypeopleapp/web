import { Navigate } from 'react-router';

/** The old address of the user creation: the users, a new one open. */
const CreateUser = () => <Navigate replace to="/instance/users?id=new" />;

export default CreateUser;
