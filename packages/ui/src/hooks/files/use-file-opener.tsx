import * as React from 'react';

/** A file's content in the page, as the hooks that read one give it. */
interface IContent {
    error: boolean;
    retry: () => void;
    url: null | string;
}

/**
 * Viewing and saving a file that is only downloaded once either is asked.
 *
 * @param name - What it is saved as.
 * @param content - What the hook that reads it gives, nothing until wanted.
 * @param onWanted - Its content is wanted: to read from now on.
 */
export default function useFileOpener(
    name: string,
    { error, retry, url }: IContent,
    onWanted: () => void,
) {
    const [saving, setSaving] = React.useState(false);
    const [open, setOpen] = React.useState(false);

    const save = React.useEffectEvent((href: string) => {
        const link = document.createElement('a');
        link.href = href;
        link.download = name;
        link.click();
    });
    React.useEffect(() => {
        if (!saving || (!url && !error)) return;
        if (url) save(url);
        setSaving(false);
    }, [error, saving, url]);

    const read = () => {
        onWanted();
        if (error) retry();
    };
    return {
        download: () => {
            read();
            setSaving(true);
        },
        downloading: saving,
        error,
        open,
        setOpen: (next: boolean) => {
            if (next) read();
            setOpen(next);
        },
        url,
    };
}
