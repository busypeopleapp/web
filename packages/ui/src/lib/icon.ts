import { createElement } from 'react';

import { Icon, type IconComponent } from '@busypeople/ui/components/icon';

const iconCache = new WeakMap<IconComponent, Map<string, IconComponent>>();

/**
 * Returns a stable component pre-bound to the given lucide name and default,
 * suitable for assignment to APIs that expect a `ComponentType` reference
 * (e.g. nav-item icons). Repeated calls with the same `default` component and
 * `lucide` name return the same component, so the underlying Lucide icon
 * stays mounted across re-renders instead of remounting and re-resolving.
 */
function getIcon({
    default: DefaultIcon,
    lucide,
}: {
    default: IconComponent;
    lucide?: string;
}): IconComponent {
    let byLucide = iconCache.get(DefaultIcon);
    if (!byLucide) {
        byLucide = new Map();
        iconCache.set(DefaultIcon, byLucide);
    }
    const key = lucide ?? '';
    let cached = byLucide.get(key);
    if (!cached) {
        const Wrapped: React.FC<React.SVGProps<SVGSVGElement>> = (props) =>
            createElement(Icon, { ...props, default: DefaultIcon, lucide });
        Wrapped.displayName = lucide ? `Icon(${lucide})` : 'Icon';
        byLucide.set(key, Wrapped);
        cached = Wrapped;
    }
    return cached;
}

export { getIcon };
