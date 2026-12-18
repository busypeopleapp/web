/**
 * The file name a download's `Content-Disposition` header gives (its UTF-8
 * `filename*` first, then `filename`), else `fallback`.
 *
 * @param contentDisposition - The response's header, if any.
 * @param fallback - The name to use when the header names none.
 */
export function attachmentFileName(
    contentDisposition: null | string | undefined,
    fallback: string,
): string {
    const header = contentDisposition ?? '';
    const encoded = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(
        header,
    )?.[1];
    if (encoded) {
        try {
            return decodeURIComponent(encoded.trim());
        } catch {
            // Badly encoded: the plain name, or the fallback.
        }
    }
    const plain = /filename\s*=\s*"([^"]*)"|filename\s*=\s*([^;]+)/.exec(
        header,
    );
    return (plain?.[1] ?? plain?.[2])?.trim() || fallback;
}

/**
 * Saves a downloaded file under `name`, as the browser saves a link's
 * download.
 *
 * @param blob - The file's bytes.
 * @param name - The name to save it under.
 */
export function saveBlob(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
