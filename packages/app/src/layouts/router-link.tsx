import React from 'react';
import { Link } from 'react-router';

/**
 * A link that navigates with the router, for components of
 * `@busypeople/ui` that take an `<a>`-like link component.
 */
export const RouterLink = React.forwardRef<
    HTMLAnchorElement,
    React.ComponentPropsWithRef<'a'>
>(({ href, ...props }, ref) => <Link ref={ref} to={href ?? '#'} {...props} />);
RouterLink.displayName = 'RouterLink';
