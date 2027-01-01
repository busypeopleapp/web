import * as React from 'react';

import { encryptFile } from '@busypeople/lib/e2ee/files';
import type { FilesApi } from '@busypeople/server/client/api';
import { ChatAttachments } from '@busypeople/ui/components/chat-attachments';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';

/** PDF.js is loaded the first time, not bundled ahead. */
const WAIT = { timeout: 15_000 };

/**
 * A PDF of some pages, "Page n" written on each; links on the first: to the
 * web, to a script, to a phone, and to its last page.
 */
function makePDF(count: number): Blob {
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> >>',
        `<< /Type /Pages /Count ${count} /Kids [${Array.from({ length: count }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>',
    ];
    const link = (y: number, action: string) =>
        `<< /Type /Annot /Subtype /Link /Rect [50 ${y} 250 ${y + 20}] ${action} >>`;
    const uri = (y: number, to: string) =>
        link(y, `/A << /S /URI /URI (${to}) >>`);
    for (let i = 0; i < count; i++) {
        const text = `BT /F1 24 Tf 50 700 Td (Page number ${i + 1}) Tj ET`;
        const links =
            i === 0
                ? `/Annots [${[
                      uri(600, 'https://example.com/report'),
                      uri(570, 'javascript:alert\\(1\\)'),
                      uri(540, 'tel:+33100000000'),
                      link(510, `/Dest [${2 + count * 2} 0 R /Fit]`),
                  ].join(' ')}]`
                : '';
        objects.push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R ${links} >>`,
            `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
        );
    }
    let pdf = '%PDF-1.7\n';
    const offsets = objects.map((object, i) => {
        const at = pdf.length;
        pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
        return at;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const at of offsets) {
        pdf += `${String(at).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([pdf], { type: 'application/pdf' });
}

const SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><script>window.hacked = true</script><circle cx="40" cy="40" r="40" fill="teal"/></svg>';

/** What the server has, by id: a file's content, or none (an error). */
const contents: Record<string, (() => Blob) | undefined> = {
    binary: () => new Blob([new Uint8Array([80, 75, 3, 4, 0, 0])]),
    brokenpdf: () => new Blob(['%PDF-1.7\nnothing that makes one']),
    csv: () => new Blob(['name,city\n"Lee, Ann",Paris']),
    html: () =>
        new Blob(['<h1 id="injected">Hi</h1>\n<script>hacked = true</script>']),
    json: () => new Blob(['{ "answer": 42 }']),
    long: () => new Blob(['a long line\n'.repeat(50_000), 'THE END']),
    pdf: () => makePDF(300),
    sealed: () => new Blob([sealed.sealed as Uint8Array<ArrayBuffer>]),
    svg: () => new Blob([SVG]),
    text: () => new Blob(['First line\n  second, indented: é\n']),
};

const get = fn(
    async (
        _workspace: string,
        id: string,
        options?: { responseType?: string },
    ) => {
        const content = contents[id]?.();
        if (!content) throw new Error('unreachable');
        return {
            data:
                options?.responseType === 'arraybuffer'
                    ? await content.arrayBuffer()
                    : content,
        };
    },
);

const withFiles = (Story: React.ComponentType) => {
    // Its own workspace: what was downloaded is kept for the session.
    const [id] = React.useState(() => `viewer-${Math.random()}`);
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                files: { filesIdContentGet: get } as unknown as FilesApi,
            }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id } as Workspace }}
            >
                <Story />
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
};

const file = (id: string, name: string, mime_type: string) => ({
    id,
    mime_type,
    name,
    size: 2048,
});

const sealed = encryptFile(new TextEncoder().encode('# Secret\n'));

/** What was saved: names, in turn. */
const saved: string[] = [];

const meta: Meta<typeof ChatAttachments> = {
    beforeEach: () => {
        get.mockClear();
        saved.length = 0;
        // Nothing is really saved: Chromium would ask where.
        spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
            function (this: HTMLAnchorElement) {
                saved.push(this.download);
            },
        );
    },
    component: ChatAttachments,
    decorators: [withFiles],
    title: 'UI/FileViewer',
};

export default meta;
type Story = StoryObj<typeof ChatAttachments>;

/** Opens a file's card; gives its window. */
async function openFile(canvasElement: HTMLElement, name: string) {
    await userEvent.click(
        await within(canvasElement).findByRole('button', {
            name: `Open ${name}`,
        }),
    );
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
        'dialog',
        { name },
    );
    return { dialog, view: within(dialog) };
}

const code = (dialog: HTMLElement) =>
    waitFor(() => {
        const pre = dialog.querySelector('pre');
        if (!pre) throw new Error('no text yet');
        return pre;
    }, WAIT);

/** A PDF: its pages to scroll and zoom, few of them drawn. */
export const PDF: Story = {
    args: { files: [file('pdf', 'report.pdf', 'application/pdf')] },
    play: async ({ canvasElement }) => {
        await expect(get).not.toHaveBeenCalled();
        const { dialog, view } = await openFile(canvasElement, 'report.pdf');
        await expect(
            await view.findByText('Page number 1', {}, WAIT),
        ).toBeInTheDocument();
        await expect(view.getByText('Page 1 of 300')).toBeVisible();
        await expect(
            view.getByRole('region', { name: 'Page 1' }),
        ).toBeInTheDocument();
        const drawn = () => dialog.querySelectorAll('.page canvas').length;
        await expect(drawn()).toBeLessThan(15);

        // Its links: the web in a new tab, the document, nothing else.
        const link = await waitFor(() => {
            const a = dialog.querySelector('a[href^="https:"]');
            if (!a) throw new Error('no link yet');
            return a;
        }, WAIT);
        await expect(link).toHaveAttribute(
            'href',
            'https://example.com/report',
        );
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(
            dialog.querySelector('a[href^="tel"], a[href^="javascript"]'),
        ).toBeNull();

        // The keyboard is on the pages.
        const pages = view.getByRole('region', { name: 'report.pdf' });
        await waitFor(() => expect(pages).toHaveFocus());
        const width = () =>
            dialog.querySelector('.page')!.getBoundingClientRect().width;
        const before = width();
        await userEvent.keyboard('+');
        await waitFor(() => expect(width()).toBeGreaterThan(before));
        await userEvent.click(view.getByRole('button', { name: 'Zoom out' }));
        await userEvent.click(view.getByRole('button', { name: 'Zoom out' }));
        await waitFor(() => expect(width()).toBeLessThan(before));
        await userEvent.click(
            view.getByRole('button', { name: 'Fit to width' }),
        );
        await waitFor(() => expect(width()).toBeCloseTo(before, 0));

        pages.scrollTop = pages.scrollHeight;
        await expect(
            await view.findByText('Page number 300', {}, WAIT),
        ).toBeInTheDocument();
        await expect(view.getByText('Page 300 of 300')).toBeVisible();
        await expect(drawn()).toBeLessThan(15);
        await expect(get).toHaveBeenCalledOnce();
    },
};

/** A text, its line breaks kept; closed from the keyboard. */
export const Text: Story = {
    args: {
        files: [file('text', 'notes.txt', 'text/plain; charset=utf-8')],
    },
    play: async ({ canvas, canvasElement }) => {
        const card = await canvas.findByRole('button', {
            name: 'Open notes.txt',
        });
        card.focus();
        await userEvent.keyboard('{Enter}');
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'notes.txt' });
        const pre = await code(dialog);
        await expect(pre.textContent).toBe(
            'First line\n  second, indented: é\n',
        );
        await expect(pre).toHaveStyle({ whiteSpace: 'pre-wrap' });
        await waitFor(() =>
            expect(
                within(dialog).getByRole('region', { name: 'notes.txt' }),
            ).toHaveFocus(),
        );
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        await waitFor(() => expect(card).toHaveFocus());
    },
};

/** Downloaded from its card, then from the viewer: read once. */
export const Downloads: Story = {
    args: { files: [file('text', 'notes.txt', 'text/plain')] },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Download notes.txt' }),
        );
        await waitFor(() => expect(saved).toEqual(['notes.txt']));
        const { dialog, view } = await openFile(canvasElement, 'notes.txt');
        await code(dialog);
        await expect(saved).toHaveLength(1);
        await userEvent.click(
            view.getByRole('button', { name: 'Download notes.txt' }),
        );
        await waitFor(() => expect(saved).toHaveLength(2));
        await expect(get).toHaveBeenCalledOnce();
    },
};

/** It can't be read: said, and its download tries again. */
export const Unreachable: Story = {
    args: { files: [file('later', 'notes.txt', 'text/plain')] },
    play: async ({ canvasElement }) => {
        const { dialog, view } = await openFile(canvasElement, 'notes.txt');
        const alert = await view.findByRole('alert');
        await expect(alert).toHaveTextContent('This file could not be read.');
        contents.later = () => new Blob(['back']);
        try {
            await userEvent.click(
                within(alert).getByRole('button', { name: 'Download' }),
            );
            await waitFor(() => expect(saved).toEqual(['notes.txt']));
            await expect((await code(dialog)).textContent).toBe('back');
        } finally {
            delete contents.later;
        }
    },
};

/** Damaged, or not what its name says: said, and it can be downloaded. */
export const Broken: Story = {
    args: {
        files: [
            file('brokenpdf', 'broken.pdf', 'application/pdf'),
            file('binary', 'archive.log', 'application/octet-stream'),
        ],
    },
    play: async ({ canvasElement }) => {
        for (const [name, said] of [
            ['broken.pdf', /This file is damaged/],
            ['archive.log', /This file is not a text/],
        ] as const) {
            const { dialog, view } = await openFile(canvasElement, name);
            const alert = await view.findByRole('alert', {}, WAIT);
            await expect(alert).toHaveTextContent(said);
            await userEvent.click(
                within(alert).getByRole('button', { name: 'Download' }),
            );
            await waitFor(() => expect(saved).toContain(name));
            await userEvent.keyboard('{Escape}');
            await waitFor(() => expect(dialog).not.toBeInTheDocument());
        }
    },
};

/** A long text: its beginning, said as such. */
export const LongText: Story = {
    args: { files: [file('long', 'server.log', 'application/octet-stream')] },
    play: async ({ canvasElement }) => {
        const { dialog, view } = await openFile(canvasElement, 'server.log');
        const pre = await code(dialog);
        await expect(pre.textContent).toHaveLength(512 * 1024);
        await expect(pre.textContent).not.toContain('THE END');
        await expect(view.getByRole('note')).toHaveTextContent(
            /only its first 512/,
        );
    },
};

/** HTML is a text like another: shown, never run. */
export const HTMLAsText: Story = {
    args: { files: [file('html', 'page.html', 'text/html')] },
    play: async ({ canvasElement }) => {
        const { dialog } = await openFile(canvasElement, 'page.html');
        const pre = await code(dialog);
        await waitFor(() =>
            expect(pre.querySelector('.hljs-name')).toHaveTextContent('h1'),
        );
        await expect(pre.textContent).toBe(
            '<h1 id="injected">Hi</h1>\n<script>hacked = true</script>',
        );
        await expect(dialog.querySelector('#injected, script')).toBeNull();
        await expect('hacked' in window).toBe(false);
    },
};

/** Code and tables in colors, those of the theme. */
export const Highlighted: Story = {
    args: {
        files: [
            file('json', 'data.json', 'application/json'),
            file('csv', 'people.csv', 'text/csv'),
        ],
    },
    play: async ({ canvasElement }) => {
        const root = canvasElement.ownerDocument.documentElement;
        const wasDark = root.classList.contains('dark');
        const { dialog } = await openFile(canvasElement, 'data.json');
        const number = await waitFor(() => {
            const found = dialog.querySelector('.hljs-number');
            if (!found) throw new Error('not highlighted yet');
            return found;
        }, WAIT);
        try {
            root.classList.remove('dark');
            await waitFor(() =>
                expect(number).toHaveStyle({ color: 'rgb(5, 80, 174)' }),
            );
            root.classList.add('dark');
            await waitFor(() =>
                expect(number).toHaveStyle({ color: 'rgb(121, 192, 255)' }),
            );
        } finally {
            root.classList.toggle('dark', wasDark);
        }
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(dialog).not.toBeInTheDocument());

        const csv = await openFile(canvasElement, 'people.csv');
        await waitFor(() =>
            expect(
                [...csv.dialog.querySelectorAll('.csv-column-0')].map(
                    (cell) => cell.textContent,
                ),
            ).toEqual(['name', '"Lee, Ann"']),
        );
    },
};

/** An SVG shows, its scripts don't run. */
export const SVGImage: Story = {
    args: { files: [file('svg', 'logo.svg', 'image/svg+xml')] },
    play: async ({ canvasElement }) => {
        const { view } = await openFile(canvasElement, 'logo.svg');
        const image = await view.findByRole('img', { name: 'logo.svg' }, WAIT);
        await waitFor(() =>
            expect((image as HTMLImageElement).naturalWidth).toBe(80),
        );
        await expect(image.getAttribute('src')).toMatch(/^data:image\/svg/);
        await expect('hacked' in window).toBe(false);
    },
};

/** What no viewer shows is only to download. */
export const OnlyToDownload: Story = {
    args: { files: [file('zip', 'photos.zip', 'application/zip')] },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Download photos.zip' }),
        ).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: /^Open/ }),
        ).toBeNull();
    },
};

/** A private chat's: decrypted here, with its key and type. */
export const PrivateChat: Story = {
    args: {
        files: [
            {
                ...file('sealed', 'secret.md', 'text/markdown'),
                key: sealed.key,
            },
        ],
    },
    play: async ({ canvasElement }) => {
        const { dialog } = await openFile(canvasElement, 'secret.md');
        const pre = await code(dialog);
        await expect(pre.textContent).toBe('# Secret\n');
        await waitFor(() =>
            expect(pre.querySelector('.hljs-section')).toBeVisible(),
        );
    },
};
