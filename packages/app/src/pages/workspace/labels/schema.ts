import {
    labelNameProblem,
    normalizeLabelName,
    sameLabelName,
} from '@busypeople/lib/labels/names';
import type { ILabelCategory, ILabelValue } from '@busypeople/lib/labels/types';
import type {
    LabelsrestCategoryPatchBody,
    LabelsrestValuePatchBody,
    LabelsrestCategoryBody,
    LabelsrestValueBody,
} from '@busypeople/server/client/api';
import {
    zLabelsrestCategoryBody,
    zLabelsrestValueBody,
} from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** What the label forms say, translated by the caller. */
export interface ILabelFormMessages {
    /** A name (or short name) breaking the rules. */
    name: string;
    /** A short name breaking the rules. */
    short: string;
    /** A name already used in its scope. */
    takenName: string;
    /** A short name already used in its scope. */
    takenShort: string;
}

/** A category as the settings edit it. */
type Category = ILabelCategory & { description?: null | string };
/** A value as the settings edit it. */
type Value = ILabelValue & { description?: null | string };

/** Names and short names already used where this one goes. */
export interface ITakenNames {
    names: string[];
    shorts: string[];
}

const post = zLabelsrestCategoryBody.shape;
const postValue = zLabelsrestValueBody.shape;

/** The fields categories and values share, with the name rules. */
function sharedFields(messages: ILabelFormMessages, taken: ITakenNames) {
    return {
        color: z.union([z.literal(''), z.string().regex(/^#[0-9a-f]{6}$/i)]),
        description: z.string().trim().pipe(postValue.description.unwrap()),
        name: z
            .string()
            .transform(normalizeLabelName)
            .superRefine((name, ctx) => {
                if (name === '') {
                    // Reported as a missing value: the error map says it.
                    ctx.addIssue({
                        code: 'invalid_type',
                        expected: 'string',
                        input: undefined,
                    });
                } else if (labelNameProblem(name)) {
                    ctx.addIssue({ code: 'custom', message: messages.name });
                } else if (taken.names.some((t) => sameLabelName(t, name))) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.takenName,
                    });
                }
            }),
        short: z
            .string()
            .transform(normalizeLabelName)
            .superRefine((short, ctx) => {
                if (short === '') return;
                if (labelNameProblem(short, { short: true })) {
                    ctx.addIssue({ code: 'custom', message: messages.short });
                } else if (taken.shorts.some((t) => sameLabelName(t, short))) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.takenShort,
                    });
                }
            }),
    };
}

/** A category's form: its names, description, color, priority, `multiple`. */
export function categorySchema(
    messages: ILabelFormMessages,
    taken: ITakenNames,
) {
    return z.object({
        ...sharedFields(messages, taken),
        multiple: post.multiple.unwrap(),
        priority: post.priority.unwrap().unwrap(),
    });
}

/** A value's form: its names, description and color. */
export function valueSchema(messages: ILabelFormMessages, taken: ITakenNames) {
    return z.object(sharedFields(messages, taken));
}

export type CategoryFormInput = z.input<ReturnType<typeof categorySchema>>;
export type CategoryFormValues = z.output<ReturnType<typeof categorySchema>>;
export type ValueFormInput = z.input<ReturnType<typeof valueSchema>>;
export type ValueFormValues = z.output<ReturnType<typeof valueSchema>>;

/** A category's form values: empty for a new one (priority 3). */
export function categoryFormValues(category?: Category): CategoryFormValues {
    return {
        color: category?.color ?? '',
        description: category?.description ?? '',
        multiple: category?.multiple ?? false,
        name: category?.name ?? '',
        priority: category?.priority ?? 3,
        short: category?.short ?? '',
    };
}

/** A value's form values: empty for a new one. */
export function valueFormValues(value?: Value): ValueFormValues {
    return {
        color: value?.color ?? '',
        description: value?.description ?? '',
        name: value?.name ?? '',
        short: value?.short ?? '',
    };
}

/** The names taken in a scope, but this item's (being edited). */
export function takenNames(
    items: { id: string; name: string; short: null | string }[],
    except?: string,
): ITakenNames {
    const others = items.filter((i) => i.id !== except);
    return {
        names: others.map((i) => i.name),
        shorts: others.flatMap((i) => (i.short ? [i.short] : [])),
    };
}

/** What's set of the fields both share: empty ones left out. */
function postShared(values: ValueFormValues) {
    return {
        name: values.name,
        ...(values.short ? { short: values.short } : {}),
        ...(values.description ? { description: values.description } : {}),
        ...(values.color ? { color: values.color.toLowerCase() } : {}),
    };
}

/** Body of a new category. */
export function toCategoryPostInput(
    values: CategoryFormValues,
): LabelsrestCategoryBody {
    return {
        ...postShared(values),
        multiple: values.multiple,
        priority: values.priority,
    };
}

/** Body of a new value. */
export function toValuePostInput(values: ValueFormValues): LabelsrestValueBody {
    return postShared(values);
}

/**
 * What changed of the fields both share: an emptied short name or
 * description is removed (sent empty), an emptied color is grey.
 */
function patchShared(values: ValueFormValues, current: Value | Category) {
    const patch: LabelsrestValuePatchBody = {};
    if (values.name !== current.name) patch.name = values.name;
    if (values.short !== (current.short ?? '')) patch.short = values.short;
    if (values.description !== (current.description ?? '')) {
        patch.description = values.description;
    }
    if (values.color.toLowerCase() !== current.color.toLowerCase()) {
        patch.color = values.color.toLowerCase();
    }
    return patch;
}

/** Body of a category's changes; empty when nothing changed. */
export function toCategoryPatchInput(
    values: CategoryFormValues,
    category: Category,
): LabelsrestCategoryPatchBody {
    const patch: LabelsrestCategoryPatchBody = patchShared(values, category);
    if (values.priority !== category.priority) patch.priority = values.priority;
    if (values.multiple !== category.multiple) patch.multiple = values.multiple;
    return patch;
}

/** Body of a value's changes; empty when nothing changed. */
export function toValuePatchInput(
    values: ValueFormValues,
    value: Value,
): LabelsrestValuePatchBody {
    return patchShared(values, value);
}
