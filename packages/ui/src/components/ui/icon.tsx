import { DynamicIcon, type IconName, iconNames } from 'lucide-react/dynamic';

const lucideIconNameSet = new Set<string>(iconNames);

type IconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

interface IIconProps extends React.SVGProps<SVGSVGElement> {
    /**
     * Component rendered when `lucide` is missing, empty, or not a valid
     * Lucide icon name.
     */
    default: IconComponent;
    /**
     * Optional Lucide icon name (kebab-case, e.g. `"folder"`, `"list-todo"`).
     * When valid, the matching Lucide icon is rendered; otherwise the
     * `default` component is used.
     */
    lucide?: string;
}

/**
 * Renders a Lucide icon by name, falling back to a provided component when
 * the name is missing or unknown.
 *
 * Lucide icons are resolved lazily via `lucide-react/dynamic`, so the full
 * icon set is not bundled upfront.
 */
function Icon({ default: DefaultIcon, lucide, ...svgProps }: IIconProps) {
    if (!lucide || !lucideIconNameSet.has(lucide)) {
        return <DefaultIcon {...svgProps} />;
    }
    return (
        <DynamicIcon
            {...svgProps}
            fallback={() => <DefaultIcon {...svgProps} />}
            name={lucide as IconName}
        />
    );
}

export { Icon, type IconComponent, type IIconProps };
