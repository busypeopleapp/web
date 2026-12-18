import { cn } from '@busypeople/ui/lib/utils';

const CSS = `
@keyframes bp-flip {
    0% { transform: scaleX(1); }
    50% { transform: scaleX(-1); }
    100% { transform: scaleX(-1); }
}
@keyframes bp-spin {
    0% { transform: rotate(0deg); }
    50% { transform: rotate(0deg); }
    100% { transform: rotate(180deg); }
}
.bp-anim .bp-b,
.bp-anim .bp-p {
    transition: transform var(--bp-duration) ease-in-out;
}
.bp-anim .bp-r {
    transition: transform var(--bp-duration) ease-in-out var(--bp-duration);
}
.bp-anim:hover .bp-b,
.bp-anim:hover .bp-p {
    transform: scaleX(-1);
}
.bp-anim:hover .bp-r {
    transform: rotate(180deg);
}
.bp-anim-active .bp-b,
.bp-anim-active .bp-p {
    animation: bp-flip calc(var(--bp-duration) * 2) ease-in-out infinite;
}
.bp-anim-active .bp-r {
    animation: bp-spin calc(var(--bp-duration) * 2) ease-in-out infinite;
}
`;

const DOT =
    'M 210.66 189.96 C 210.66 178.04 201 168.37 189.07 168.37 C 177.14 168.37 167.48 178.04 167.48 189.96 C 167.48 201.89 177.14 211.55 189.07 211.55 C 201 211.56 210.66 201.89 210.66 189.96 z';

const RING =
    'M 130.53 190.31 C 130.53 222.7 156.88 249.04 189.26 249.04 C 221.64 249.04 248 222.7 248 190.31 C 248 157.93 221.64 131.58 189.26 131.58 C 179.47 131.58 170.24 134 162.12 138.25 C 166.74 148.66 177.14 155.93 189.26 155.93 C 208.2 155.93 223.55 171.28 223.55 190.22 C 223.55 209.16 208.2 224.51 189.26 224.51 C 169.75 224.51 154.07 208.21 155.02 188.54 L 154.85 188.48 C 154.85 183.71 154.85 162.09 154.85 142.76 C 140.12 153.45 130.53 170.78 130.53 190.31 z';

const OUTER =
    'M 159.56 116.56 L 159.56 126.23 C 159.56 128.67 159.89 131.02 160.44 133.29 C 169.11 128.89 178.89 126.4 189.26 126.4 C 224.5 126.4 253.17 155.07 253.17 190.31 C 253.17 225.55 224.5 254.22 189.26 254.22 C 154.02 254.22 125.35 225.55 125.35 190.31 C 125.35 167.74 137.13 147.87 154.85 136.5 C 154.85 124.43 154.85 114.21 154.85 111.07 C 154.85 86.79 134.71 67.11 109.86 67.11 L 109.86 190.22 C 109.86 234.08 145.41 269.63 189.26 269.63 C 233.12 269.63 268.67 234.08 268.67 190.22 C 268.67 133.95 211.61 95.55 159.56 116.56 z';

interface IBPLogoProps {
    /**
     * When true, the animation plays continuously instead of only on hover.
     *
     * @defaultValue false
     */
    animate?: boolean;
    /**
     * Additional CSS class names for the wrapper element.
     */
    className?: string;
    /**
     * Animation duration in seconds.
     *
     * @defaultValue 0.6
     */
    duration?: number;
}

/**
 * BusyPeople logo as an inline SVG with hover animation.
 *
 * On hover (or continuously when `animate` is true), the "b" and "p" letters
 * flip on their vertical axis while the whole logo rotates 180° clockwise.
 * The end state is visually identical to the start, creating a seamless loop.
 */
const BPLogo = ({ animate, className, duration = 0.3 }: IBPLogoProps) => (
    <div
        className={cn(animate ? 'bp-anim-active' : 'bp-anim', className)}
        // Animated even with Reduce motion: the brand's (styles.css).
        data-keep-motion
        style={{ '--bp-duration': `${duration}s` } as React.CSSProperties}
    >
        <style>{CSS}</style>
        <svg
            aria-label="BusyPeople"
            className={cn('overflow-visible')}
            role="img"
            viewBox="0 0 394 373.348"
            xmlns="http://www.w3.org/2000/svg"
        >
            <g className="bp-r" style={{ transformOrigin: '197px 186.674px' }}>
                <g
                    className="bp-b"
                    style={{ transformOrigin: '100px 186.674px' }}
                >
                    <g transform="matrix(1.26,0,0,1.26,100.044,127.588)">
                        <path
                            d={OUTER}
                            fill="#5BC5F4"
                            transform="translate(-189.26,-168.37)"
                        />
                    </g>
                    <g transform="matrix(1.26,0,0,1.26,99.934,155.968)">
                        <path
                            d={RING}
                            fill="#0872B9"
                            transform="translate(-189.26,-190.31)"
                        />
                    </g>
                    <g transform="matrix(1.26,0,0,1.26,99.504,155.348)">
                        <path
                            d={DOT}
                            fill="#349FD9"
                            transform="translate(-189.07,-189.96)"
                        />
                    </g>
                </g>
                <g
                    className="bp-p"
                    style={{ transformOrigin: '293px 186.674px' }}
                >
                    <g transform="matrix(1.26,0,0,-1.26,293.044,244.588)">
                        <path
                            d={OUTER}
                            fill="#5BC5F4"
                            transform="translate(-189.26,-168.37)"
                        />
                    </g>
                    <g transform="matrix(1.26,0,0,-1.26,292.934,216.208)">
                        <path
                            d={RING}
                            fill="#0872B9"
                            transform="translate(-189.26,-190.31)"
                        />
                    </g>
                    <g transform="matrix(1.26,0,0,-1.26,292.504,216.828)">
                        <path
                            d={DOT}
                            fill="#349FD9"
                            transform="translate(-189.07,-189.96)"
                        />
                    </g>
                </g>
            </g>
        </svg>
    </div>
);

export default BPLogo;
