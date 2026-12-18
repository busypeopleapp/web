import { Navigate } from 'react-router';

/** The old address of the plan creation: the plans, a new one open. */
const PlanNew = () => <Navigate replace to="/instance/plans?id=new" />;

export default PlanNew;
