---
name: forms
description: How forms are built in this React monorepo, with React Hook Form, Zod schemas generated from the OpenAPI spec (@busypeople/server/zod/zod.gen), the Form* components of @busypeople/ui/components/form, translated validation messages and setServiceErrors for server errors. Use when creating or changing a form, a create or edit page, an input bound to an API payload, form validation or form error handling, or when migrating a useState form.
---

# Forms

Every form uses **React Hook Form** for its state, a **Zod** schema for validation, and the `Form*` components of `@busypeople/ui/components/form` for its fields. Never manage field values, validation or field errors with `useState`.

## The pattern

```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { zPlansPostInput } from '@busypeople/server/zod/zod.gen';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';

const schema = zPlansPostInput.pick({ name: true, users: true });
type Values = z.infer<typeof schema>;

const form = useForm<Values>({
    defaultValues: { name: '', users: null },
    resolver: zodResolver(schema),
});

const onSubmit = async (values: Values) => {
    try {
        await plansAPI.plansPost(values);
        navigate('/instance/plans');
    } catch (err) {
        getLogger('…:onSubmit').debug('failed to create plan', describeError(err));
        const handled = setServiceErrors(form, err, {
            conflict: { field: 'name', message: __('A plan with this name already exists.') },
        });
        if (!handled) {
            // Not a service error (network…): say it on the form.
            form.setError('root', { message: __('Failed to create plan.') });
        }
    }
};

<Form form={form} onSubmit={onSubmit}>
    <FormRootError />
    <FormInput control={form.control} label={__('Name')} name="name" />
    <FormInput control={form.control} label={__('Users')} name="users" type="number" />
    <FormSubmit>{__('Create')}</FormSubmit>
</Form>
```

## Schemas

- **Start from the generated schema** of the request body: `z<Operation>Input` (for example `zPlansPostInput`, `zProjectsIdPatchInput`) from `@busypeople/server/zod/zod.gen`. It carries the server's rules (required, lengths, bounds, formats, enums), so they never drift. `pnpm generate` rebuilds it from `packages/server/openapi.yaml`; never edit it.
- **Derive the form's schema** when its shape differs from the API's: `.pick()`, `.omit()`, `.extend()`, `.refine()`. Convert to the API payload in `onSubmit` (for example GB in the form, bytes in the request).
- **Don't write messages for built-in checks**: the `I18NProvider` installs a translated error map (`@busypeople/lib/form/zod-error-map`). Write a message only for a rule of your own, through `__('…')`: `.refine((v) => …, { message: __('…') })`.
- **Schema, defaults and conversions go in a `schema.ts`** next to the form (for example `pages/admin/plans/schema.ts`), not in the component file: fast refresh needs `.tsx` files to export components only. Being plain functions, they get a Vitest `schema.test.ts`.
- **A form that both creates and edits** is one component (`pages/admin/plans/form.tsx`) taking the `useForm` instance; the component that submits it (`inspector.tsx` for plans) builds the request (`toPlanPostInput`, `toPlanPatchInput`) and handles errors. When editing, it sends only what changed, then calls `form.reset(values)` with what the server returned.
- **A rule spanning several fields** goes in `.superRefine()`. To report a missing value, add an `invalid_type` issue with `input: undefined`: the error map shows the translated "This field is required." without a new message.
- **Read a value during render with `useWatch({ control, name })`**, not `form.watch(name)`: React Compiler may cache `form.watch` and show a stale value (ESLint warns with `react-hooks/incompatible-library`).
- **Confirm before saving** (a permanent change…): don't put `confirmOnClick` on `FormSubmit`, the form would submit without waiting. Open the dialog from `onSubmit` and return; the dialog's Confirm sets a ref and calls `form.handleSubmit(onSubmit)()` again (see `pages/admin/workspaces/inspector.tsx`).
- **Keep immediate actions out of the `<form>`**: a card whose buttons act right away (add to a workspace, set as default…) goes outside `Form`, or its buttons get `type="button"`, so they don't submit the form.
- A schema that depends on runtime data (a setting's type, a project's statuses) is built in the component, in a `useMemo`.

## Components

| Component                       | Value                                                     |
|---------------------------------|-----------------------------------------------------------|
| `FormInput`                     | `string`; with `type="number"`, a number or `null` (empty) |
| `FormTextarea`                  | `string`                                                  |
| `FormSelect`                    | the selected option's `value`                             |
| `FormSwitch`, `FormCheckbox`    | `boolean`, label on the right                             |
| `FormDatePicker`                | Luxon `DateTime` or `undefined`                           |
| `FormColorPicker`               | color string                                              |
| `FormIconPicker`                | Lucide icon name or `undefined`                           |
| `FormField`                     | any control: `children` gets `{ field, id, invalid }`     |
| `FormRootError`                 | form-level error (`errors.root`)                          |
| `FormSubmit`                    | submit button, disabled while submitting                  |

`Form` renders the `<form>` and calls `onSubmit` only with valid values. Put the whole card (footer and submit button included) inside `Form`. Never pass `disabled` to a field to grey it out: React Hook Form drops disabled fields from the submitted values. Disable the control itself in a `FormField` instead (see the plan's limits).

## Server errors

`setServiceErrors(form, err, options)` puts the server's per-field errors on their fields and the rest in `errors.root`, shown by `<FormRootError />`. Pass `conflict` to show a 409 (name already taken…) on a field instead.

## Inline edits (autosave)

Pages that save one field at a time (task details, milestone details, the kanban task panel) keep that behavior: validate the new value with the field's slice of the schema before saving, and show the message next to the field:

```ts
const result = zTasksIdPatchInput.shape.title.safeParse(value);
if (!result.success) {
    setTitleError(result.error.issues[0]?.message);
    return;
}
```

## Tests

Stories with play functions (see the `ui-testing` skill): submit invalid values and check the messages, submit valid ones and check the payload. `packages/ui/src/components/ui/form.stories.tsx` shows the setup, including the error map in `beforeEach`.
