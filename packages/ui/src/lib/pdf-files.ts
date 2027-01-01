import dingbats from 'pdfjs-dist/standard_fonts/FoxitDingbats.pfb?url';
import fixed from 'pdfjs-dist/standard_fonts/FoxitFixed.pfb?url';
import fixedBold from 'pdfjs-dist/standard_fonts/FoxitFixedBold.pfb?url';
import fixedBoldItalic from 'pdfjs-dist/standard_fonts/FoxitFixedBoldItalic.pfb?url';
import fixedItalic from 'pdfjs-dist/standard_fonts/FoxitFixedItalic.pfb?url';
import serif from 'pdfjs-dist/standard_fonts/FoxitSerif.pfb?url';
import serifBold from 'pdfjs-dist/standard_fonts/FoxitSerifBold.pfb?url';
import serifBoldItalic from 'pdfjs-dist/standard_fonts/FoxitSerifBoldItalic.pfb?url';
import serifItalic from 'pdfjs-dist/standard_fonts/FoxitSerifItalic.pfb?url';
import symbol from 'pdfjs-dist/standard_fonts/FoxitSymbol.pfb?url';
import jbig2 from 'pdfjs-dist/wasm/jbig2.wasm?url';
import openjpeg from 'pdfjs-dist/wasm/openjpeg.wasm?url';

/**
 * The files PDF.js reads when a PDF needs them, served by the app: the
 * fonts a PDF may leave out, and the decoders of some images. Not its
 * Liberation fonts (Arial's and Helvetica's shapes), whose license (GPL) is
 * not one of ours: the system's own fonts show instead.
 */
const FILES: Readonly<Record<string, string>> = {
    'FoxitDingbats.pfb': dingbats,
    'FoxitFixed.pfb': fixed,
    'FoxitFixedBold.pfb': fixedBold,
    'FoxitFixedBoldItalic.pfb': fixedBoldItalic,
    'FoxitFixedItalic.pfb': fixedItalic,
    'FoxitSerif.pfb': serif,
    'FoxitSerifBold.pfb': serifBold,
    'FoxitSerifBoldItalic.pfb': serifBoldItalic,
    'FoxitSerifItalic.pfb': serifItalic,
    'FoxitSymbol.pfb': symbol,
    'jbig2.wasm': jbig2,
    'openjpeg.wasm': openjpeg,
};

/** Reads these files for PDF.js, whose own way needs a folder of them. */
export class PDFFiles {
    async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
        let url: string | undefined = FILES[filename];
        if (!url && filename.endsWith('.bcmap')) {
            const { CMAPS } = await import('@busypeople/ui/lib/pdf-cmaps');
            url = CMAPS[filename];
        }
        if (!url) throw new Error(`not served: ${filename}`);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${filename}: HTTP ${res.status}`);
        return new Uint8Array(await res.arrayBuffer());
    }
}
