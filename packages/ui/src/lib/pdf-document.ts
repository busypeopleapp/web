/** Why a PDF doesn't show. */
export type PDFProblem = 'broken' | 'password';

interface IPDFOptions {
    /** The scrolling element, absolutely positioned. */
    container: HTMLDivElement;
    /** The PDF; taken over, unusable afterwards. */
    data: ArrayBuffer;
    /** The page most in view changed, from 1. */
    onPage: (page: number) => void;
    /** The zoom changed: 1 is the real size. */
    onScale: (scale: number) => void;
    /** What a screen reader calls a page. */
    pageLabel: (page: number) => string;
    /** The element of the pages, in `container`. */
    pages: HTMLDivElement;
    /** Closes it. */
    signal: AbortSignal;
}

/** A PDF that shows. */
export interface IPDFDocument {
    /** Goes back to the width of the window. */
    fit: () => void;
    pages: number;
    /** One step closer, or further. */
    zoom: (direction: -1 | 1) => void;
}

/** What links of a PDF may lead to: anyone may have written it. */
const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/** As wide as the window, not much larger than its real size. */
const FIT = 'auto';

/**
 * PDF.js, loaded when the first PDF opens: its build for older browsers,
 * which the desktop app's may be.
 */
async function load() {
    // In this order: its viewer finds the library on the page.
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const [viewer, { PDFFiles }, worker] = await Promise.all([
        import('pdfjs-dist/legacy/web/pdf_viewer.mjs'),
        import('@busypeople/ui/lib/pdf-files'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return { PDFFiles, pdfjs, viewer };
}

/** What kept a PDF from showing, from the error of `openPDF`. */
export function pdfProblem(err: unknown): PDFProblem {
    return (err as { name?: string } | null)?.name === 'PasswordException'
        ? 'password'
        : 'broken';
}

/**
 * Shows a PDF: its pages one under the other, only those near the visible
 * ones drawn. Its scripts never run, its forms only show, and its links
 * open the web or a mail, nothing else.
 */
export async function openPDF({
    container,
    data,
    onPage,
    onScale,
    pageLabel,
    pages,
    signal,
}: IPDFOptions): Promise<IPDFDocument> {
    const { PDFFiles, pdfjs, viewer: web } = await load();
    signal.throwIfAborted();

    const task = pdfjs.getDocument({
        BinaryDataFactory: PDFFiles,
        data,
        // One thread fewer to load: the pages are drawn by this one.
        disableWorkerRendering: true,
        // The files come from `PDFFiles`.
        useWorkerFetch: false,
        verbosity: pdfjs.VerbosityLevel.ERRORS,
    });
    signal.addEventListener('abort', () => void task.destroy(), {
        once: true,
    });
    const pdf = await task.promise;
    // Can't be read: no page would show.
    await pdf.getPage(1);
    signal.throwIfAborted();

    const eventBus = new web.EventBus();
    const linkService = new (class extends web.PDFLinkService {
        addLinkAttributes(link: HTMLAnchorElement, url: string) {
            if (!LINK_PROTOCOLS.has(URL.parse(url)?.protocol ?? '')) return;
            link.href = url;
            link.rel = 'noopener noreferrer';
            link.target = '_blank';
            link.title = url;
        }
    })({ eventBus });
    const options = {
        // Missing from its types.
        abortSignal: signal,
        // No fields to fill: they show as the PDF draws them.
        annotationMode: pdfjs.AnnotationMode.ENABLE,
        container,
        eventBus,
        // The icons of its notes, hidden: none to ask for.
        imageResourcesPath: 'data:,',
        // Instead of its own texts, in English: only the pages have one.
        l10n: {
            getDirection: () => 'ltr',
            getLanguage: () => 'en-us',
            pause: () => undefined,
            resume: () => undefined,
            translate: () => Promise.resolve(),
        } as never,
        linkService,
        removePageBorders: true,
        viewer: pages,
    };
    const viewer = new web.PDFViewer(options);
    linkService.setViewer(viewer);

    const fit = () => {
        viewer.currentScaleValue = FIT;
    };
    const ready = new Promise<void>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason as Error), {
            once: true,
        });
        eventBus.on('pagesinit', () => {
            for (let i = 0; i < pdf.numPages; i++) {
                const { div } = viewer.getPageView(i) as {
                    div: HTMLElement;
                };
                div.ariaLabel = pageLabel(i + 1);
            }
            fit();
            resolve();
        });
    });
    eventBus.on('pagechanging', (e: { pageNumber: number }) =>
        onPage(e.pageNumber),
    );
    eventBus.on('scalechanging', (e: { scale: number }) => onScale(e.scale));

    viewer.setDocument(pdf);
    linkService.setDocument(pdf);
    await ready;

    // The window changed: still as wide.
    const observer = new ResizeObserver(() => {
        if (viewer.currentScaleValue === FIT) fit();
    });
    observer.observe(container);
    signal.addEventListener(
        'abort',
        () => {
            observer.disconnect();
            viewer.setDocument(null as never);
        },
        { once: true },
    );

    return {
        fit,
        pages: pdf.numPages,
        zoom: (direction) => viewer.updateScale({ steps: direction }),
    };
}
