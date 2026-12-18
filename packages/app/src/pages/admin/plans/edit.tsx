import { Navigate, useParams } from 'react-router';

/** The old address of a plan: the plans, that one open. */
const PlanEdit = () => {
    const { id } = useParams<{ id: string }>();
    return (
        <Navigate
            replace
            to={`/instance/plans${id ? `?id=${encodeURIComponent(id)}` : ''}`}
        />
    );
};

export default PlanEdit;
