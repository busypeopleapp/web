import React from 'react';

import locales from '@busypeople/locales/list';
import type { ILocale } from '@busypeople/locales/types/locale';
import { LocaleButton } from '@busypeople/ui/buttons/locale';
import I18NContext, {
    type I18NContextValue,
} from '@busypeople/ui/hooks/i18n/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const localeMap = new Map(locales.map((l) => [l.code, l]));
const identity = (s: string) => s;

const meta: Meta<typeof LocaleButton> = {
    component: LocaleButton,
    decorators: [
        (Story) => {
            const [locale, setLocaleState] = React.useState<ILocale>(
                locales[0],
            );

            const value: I18NContextValue = {
                __: identity,
                __d: identity,
                __dn: identity,
                __dnp: identity,
                __dp: identity,
                __n: identity,
                __np: identity,
                __p: identity,
                dgettext: identity,
                dngettext: identity,
                dnpgettext: identity,
                dpgettext: identity,
                gettext: identity,
                locale,
                locales,
                ngettext: identity,
                npgettext: identity,
                pgettext: identity,
                setLocale: (code: string) => {
                    const found = localeMap.get(code);
                    if (found) {
                        setLocaleState(found);
                    }
                },
            };

            return (
                <I18NContext.Provider value={value}>
                    <Story />
                </I18NContext.Provider>
            );
        },
    ],
    tags: ['autodocs'],
    title: 'Buttons/LocaleButton',
};

export default meta;
type Story = StoryObj<typeof LocaleButton>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toBeInTheDocument();
        await expect(trigger).toHaveAttribute('data-slot', 'locale-button');
        await expect(trigger).toHaveTextContent('\u{1F1FA}\u{1F1F8}');
    },
};

export const OpenDropdown: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const enOption = body.getByText('English (United States)');
        const frOption = body.getByText('Français');

        await expect(enOption).toBeInTheDocument();
        await expect(frOption).toBeInTheDocument();
    },
};

export const SelectLocale: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveTextContent('\u{1F1FA}\u{1F1F8}');

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const frOption = body.getByText('Français');

        await userEvent.click(frOption);

        await expect(trigger).toHaveTextContent('\u{1F1EB}\u{1F1F7}');
    },
};

export const WithClassName: Story = {
    args: {
        className: 'custom-class',
    },
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveClass('custom-class');
    },
};
