import { iconNames } from 'lucide-react/dynamic';

const names: ReadonlySet<string> = new Set(iconNames);

/** Whether our version of Lucide has an icon of this name (`folder`). */
export function isLucideIcon(name: string): boolean {
    return names.has(name);
}
