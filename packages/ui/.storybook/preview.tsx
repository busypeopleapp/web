/* eslint-disable react-refresh/only-export-components */
import '../src/styles/styles.css';

import React, { useEffect, useLayoutEffect, useState } from 'react';

import {
    DocsContainer,
    type DocsContainerProps,
} from '@storybook/addon-docs/blocks';
import type { Preview } from '@storybook/react-vite';
import { GLOBALS_UPDATED } from 'storybook/internal/core-events';
import { create, themes } from 'storybook/theming/create';

const darkTheme = create({
    ...themes.dark,
    appContentBg: 'oklch(0.145 0 0)',
    appPreviewBg: 'oklch(0.145 0 0)',
});

function applyDarkClass(isDark: boolean) {
    document.documentElement.classList.toggle('dark', isDark);
}

function getInitialTheme(context: DocsContainerProps['context']): boolean {
    try {
        const stories = context.componentStories();
        if (stories.length > 0) {
            return context.getStoryContext(stories[0]).globals.theme === 'dark';
        }
    } catch {
        // MDX-only pages may not have stories attached.
    }
    return false;
}

function ThemedDocsContainer(
    props: React.PropsWithChildren<DocsContainerProps>,
) {
    const [isDark, setIsDark] = useState(() => {
        const dark = getInitialTheme(props.context);
        applyDarkClass(dark);
        return dark;
    });

    useEffect(() => {
        const channel = props.context.channel;
        const onGlobalsUpdated = (changed: {
            globals: Record<string, unknown>;
        }) => {
            setIsDark(changed.globals.theme === 'dark');
        };

        channel.on(GLOBALS_UPDATED, onGlobalsUpdated);
        return () => channel.off(GLOBALS_UPDATED, onGlobalsUpdated);
    }, [props.context.channel]);

    useLayoutEffect(() => {
        applyDarkClass(isDark);
    }, [isDark]);

    return (
        <DocsContainer {...props} theme={isDark ? darkTheme : themes.light}>
            {props.children}
        </DocsContainer>
    );
}

const preview: Preview = {
    decorators: [
        (Story, context) => {
            const isDark = context.globals.theme === 'dark';

            useLayoutEffect(() => {
                applyDarkClass(isDark);
                document.body.style.backgroundColor = isDark
                    ? 'oklch(0.145 0 0)'
                    : 'oklch(1 0 0)';
            }, [isDark]);

            return Story();
        },
    ],
    globalTypes: {
        theme: {
            description: 'Toggle light/dark theme',
            toolbar: {
                dynamicTitle: true,
                icon: 'mirror',
                items: [
                    { icon: 'sun', title: 'Light', value: 'light' },
                    { icon: 'moon', title: 'Dark', value: 'dark' },
                ],
                title: 'Theme',
            },
        },
    },
    initialGlobals: {
        theme: 'light',
    },
    parameters: {
        a11y: {
            // 'todo' - show a11y violations in the test UI only
            // 'error' - fail CI on a11y violations
            // 'off' - skip a11y checks entirely
            test: 'todo',
        },

        controls: {
            matchers: {
                color: /(background|color)$/i,
                date: /Date$/i,
            },
        },

        docs: {
            container: ThemedDocsContainer,
        },
    },
};

export default preview;
