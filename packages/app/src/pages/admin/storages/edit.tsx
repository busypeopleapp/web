import { Navigate, useParams } from 'react-router';

/** The old address of a storage: the storages, that one open. */
const StorageEdit = () => {
    const { id } = useParams<{ id: string }>();
    return (
        <Navigate
            replace
            to={`/instance/storages${id ? `?id=${encodeURIComponent(id)}` : ''}`}
        />
    );
};

export default StorageEdit;
