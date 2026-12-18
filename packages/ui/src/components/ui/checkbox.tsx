import { BaseCheckbox } from '@busypeople/ui/components/base-checkbox';

import { Checkbox as CheckboxPrimitive } from 'radix-ui';

type ICheckboxProps = React.ComponentProps<typeof CheckboxPrimitive.Root>;

/**
 * A styled checkbox control built on {@link BaseCheckbox}.
 *
 * For labels, helper text, and error messages, compose with {@link Field}
 * components.
 */
function Checkbox(props: ICheckboxProps) {
    return <BaseCheckbox {...props} />;
}

export { Checkbox, type ICheckboxProps };
