import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import QRCode from 'qrcode';

interface IQrCodeProps {
    className?: string;
    /** What the code says to screen readers. */
    label: string;
    /** Its width and height, in CSS pixels. */
    size?: number;
    /** The text it holds. */
    value: string;
}

/**
 * A QR code of a text, drawn as SVG in the page (nothing is sent
 * anywhere): dark on a white square, so it scans in dark mode too.
 */
function QrCode({ className, label, size = 192, value }: IQrCodeProps) {
    const [svg, setSvg] = React.useState<null | string>(null);

    React.useEffect(() => {
        let cancelled = false;
        QRCode.toString(value, {
            errorCorrectionLevel: 'M',
            margin: 2,
            type: 'svg',
        })
            .then((markup) => {
                if (!cancelled) setSvg(markup);
            })
            .catch(() => {
                if (!cancelled) setSvg(null);
            });
        return () => {
            cancelled = true;
        };
    }, [value]);

    // The SVG markup is made from our own value by the QR library.
    return (
        <div
            aria-label={label}
            className={cn('bg-white', 'p-2', 'rounded-md', className)}
            dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
            data-slot="qr-code"
            role="img"
            style={{ height: size, width: size }}
        />
    );
}

export { QrCode };
