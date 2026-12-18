import * as projectAnnotations from '../.storybook/preview';

import * as a11yAddonAnnotations from '@storybook/addon-a11y/preview';
import { setProjectAnnotations } from '@storybook/react-vite';
import { configure } from 'storybook/test';

// waitFor and the findBy queries give up after 5 s instead of 1 s: on a
// loaded CI runner, a picture, a dialog or a save can take longer than a
// second. A check that succeeds sooner still ends at once.
configure({ asyncUtilTimeout: 5_000 });

// Suppress WebGL context creation errors from @react-three/fiber in headless
// Chromium where a GPU context is unavailable. Without this handler vitest
// reports an unhandled promise rejection even though all tests pass.
window.addEventListener('unhandledrejection', (event) => {
    if (
        event.reason instanceof Error &&
        event.reason.message.includes('WebGL')
    ) {
        event.preventDefault();
    }
});

// This is an important step to apply the right configuration when testing your stories.
// More info at: https://storybook.js.org/docs/api/portable-stories/portable-stories-vitest#setprojectannotations
setProjectAnnotations([a11yAddonAnnotations, projectAnnotations]);
