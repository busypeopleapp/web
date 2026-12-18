import { Navigate, useLocation } from 'react-router';

/** To the sign-in, keeping the query (why they were sent here). */
export const ToLogin = () => {
    const { search } = useLocation();
    return <Navigate replace to={{ pathname: '/login', search }} />;
};
