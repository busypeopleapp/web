import { Navigate } from 'react-router';

/** The old address of the storage creation: the storages, a new one open. */
const StorageCreate = () => <Navigate replace to="/instance/storages?id=new" />;

export default StorageCreate;
