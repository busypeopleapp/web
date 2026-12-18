import { Navigate, useParams } from 'react-router';

/** The old address of a user: the users, that one open. */
const UserEdit = () => {
    const { id } = useParams<{ id: string }>();
    return (
        <Navigate
            replace
            to={`/instance/users${id ? `?id=${encodeURIComponent(id)}` : ''}`}
        />
    );
};

export default UserEdit;
