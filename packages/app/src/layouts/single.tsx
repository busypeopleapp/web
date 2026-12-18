import { Outlet } from 'react-router';

import { SingleLayout } from '@busypeople/ui/layout/single';
import { SingleNavbar } from '@busypeople/ui/navbar/single';

interface ISingleLayoutRouteProps {
    /**
     * Additional classes applied to the box wrapping the page content.
     */
    contentClassName?: string;
    /**
     * A plain color behind the page, without the animation.
     */
    plain?: boolean;
}

const SingleLayoutRoute = ({
    contentClassName,
    plain,
}: ISingleLayoutRouteProps) => {
    return (
        <SingleLayout
            content={<Outlet />}
            contentClassName={contentClassName}
            navbar={<SingleNavbar />}
            plain={plain}
        />
    );
};

export default SingleLayoutRoute;
