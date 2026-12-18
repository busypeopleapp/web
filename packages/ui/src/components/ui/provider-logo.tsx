import React from 'react';

import { connectionKindOf } from '@busypeople/lib/auth/sign-in';
import { cn } from '@busypeople/ui/lib/utils';

import { Fingerprint } from 'lucide-react';

/*
 * The providers' own logos, from their brand kits, unmodified (their
 * guidelines forbid recolouring or redrawing them):
 * - Google: the "G" of the icon-only sign-in button
 *   (developers.google.com/identity/branding-guidelines), cropped to the
 *   "G" without the button's frame;
 * - Microsoft: the symbol of the Microsoft Entra branding guidelines
 *   (learn.microsoft.com/entra/identity-platform/howto-add-branding-in-apps);
 * - GitHub: the Invertocat (brand.github.com), black, or the white one on a
 *   dark theme;
 * - Apple: the apple (commons.wikimedia.org/wiki/File:Apple_logo_black.svg),
 *   black, or white on a dark theme;
 * - LinkedIn: lucide's icon (lucide-static 0.460.0, ISC), dropped from
 *   lucide-react since, in the text's colour.
 */

const GOOGLE_GRADIENT =
    'conic-gradient(from 90deg,rgba(255, 70, 65, 1) 0deg,rgba(255, 70, 65, 1) 4.14555deg,rgba(49, 134, 255, 1) 39.154deg,rgba(49, 134, 255, 1) 72.0044deg,rgba(0, 165, 183, 1) 96.7463deg,rgba(14, 188, 95, 1) 120.897deg,rgba(14, 188, 95, 1) 154.722deg,rgba(108, 196, 0, 1) 179.136deg,rgba(255, 204, 0, 1) 203.588deg,rgba(255, 211, 20, 1) 226.915deg,rgba(255, 204, 0, 1) 251.688deg,rgba(255, 106, 43, 1) 273.129deg,rgba(253, 70, 65, 1) 289.305deg,rgba(255, 70, 65, 1) 359.593deg,rgba(255, 70, 65, 1) 360deg)';

const APPLE =
    'M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z';

const GITHUB =
    'M41.4395 69.3848C28.8066 67.8535 19.9062 58.7617 19.9062 46.9902C19.9062 42.2051 21.6289 37.0371 24.5 33.5918C23.2559 30.4336 23.4473 23.7344 24.8828 20.959C28.7109 20.4805 33.8789 22.4902 36.9414 25.2656C40.5781 24.1172 44.4062 23.543 49.0957 23.543C53.7852 23.543 57.6133 24.1172 61.0586 25.1699C64.0254 22.4902 69.2891 20.4805 73.1172 20.959C74.457 23.543 74.6484 30.2422 73.4043 33.4961C76.4668 37.1328 78.0937 42.0137 78.0937 46.9902C78.0937 58.7617 69.1934 67.6621 56.3691 69.2891C59.623 71.3945 61.8242 75.9883 61.8242 81.252L61.8242 91.2051C61.8242 94.0762 64.2168 95.7031 67.0879 94.5547C84.4102 87.9512 98 70.6289 98 49.1914C98 22.1074 75.9883 6.69539e-07 48.9043 4.309e-07C21.8203 1.92261e-07 -1.9479e-07 22.1074 -4.3343e-07 49.1914C-6.20631e-07 70.4375 13.4941 88.0469 31.6777 94.6504C34.2617 95.6074 36.75 93.8848 36.75 91.3008L36.75 83.6445C35.4102 84.2188 33.6875 84.6016 32.1562 84.6016C25.8398 84.6016 22.1074 81.1563 19.4277 74.7441C18.375 72.1602 17.2266 70.6289 15.0254 70.3418C13.877 70.2461 13.4941 69.7676 13.4941 69.1934C13.4941 68.0449 15.4082 67.1836 17.3223 67.1836C20.0977 67.1836 22.4902 68.9063 24.9785 72.4473C26.8926 75.2227 28.9023 76.4668 31.2949 76.4668C33.6875 76.4668 35.2187 75.6055 37.4199 73.4043C39.0469 71.7773 40.291 70.3418 41.4395 69.3848Z';

interface IProviderLogoProps {
    className?: string;
    /** A social provider's id, a connection's method or a connection kind. */
    provider: string;
}

// Google's "G": its gradient drawn through ids unique to each instance.
const GoogleLogo = ({ className }: { className?: string }) => {
    const base = React.useId();
    const id = (name: string) => `${base}-${name}`;
    const ref = (name: string) => `url(#${id(name)})`;
    return (
        <svg
            aria-hidden
            className={className}
            fill="none"
            viewBox="10 10 20 20"
            xmlns="http://www.w3.org/2000/svg"
        >
            <mask
                height="20"
                id={id('mask0')}
                maskUnits="userSpaceOnUse"
                style={{ maskType: 'alpha' }}
                width="20"
                x="10"
                y="10"
            >
                <path
                    d="M29.3987 18.1814H19.9849V22.0445H25.3598C25.1286 23.294 24.4294 24.3596 23.3676 25.0712C22.4746 25.6716 21.3266 26.0211 19.9849 26.0211C17.3864 26.0211 15.1823 24.2666 14.3947 21.9004C14.1952 21.2989 14.0853 20.6599 14.0853 19.9983C14.0853 19.3367 14.1952 18.6966 14.3947 18.0962C15.1823 15.7311 17.3864 13.9755 19.9849 13.9755C21.4524 13.9755 22.767 14.4816 23.8039 15.4713L26.6653 12.6057C24.936 10.9908 22.6786 10 19.9849 10C16.0832 10 12.705 12.2414 11.0618 15.5076C10.383 16.8592 10 18.3834 10 19.9994C10 21.6155 10.383 23.1396 11.0618 24.4913C12.705 27.7597 16.0832 30 19.9849 30C22.6797 30 24.9485 29.1137 26.6018 27.5861C28.4887 25.8452 29.5732 23.2702 29.5732 20.2275C29.5732 19.5182 29.5131 18.835 29.3987 18.1825V18.1814Z"
                    fill="#E94FFF"
                />
            </mask>
            <g mask={ref('mask0')}>
                <g filter={ref('filter0_f')}>
                    <g clipPath={ref('paint0_angular_clip_path')}>
                        <g transform="matrix(0.00804129 -0.00805186 0.00804128 0.00805186 19.6819 19.7927)">
                            <foreignObject
                                height="4211.29"
                                width="4211.29"
                                x="-2105.64"
                                y="-2105.64"
                            >
                                <div
                                    style={{
                                        background: GOOGLE_GRADIENT,
                                        height: '100%',
                                        opacity: 1,
                                        width: '100%',
                                    }}
                                />
                            </foreignObject>
                        </g>
                    </g>
                    <path d="M7.25922 19.7927C7.25922 12.6759 13.0209 6.90668 20.1283 6.90668C27.2357 6.90668 32.9973 12.6759 32.9973 19.7927C32.9973 26.9094 27.2357 32.6786 20.1283 32.6786C13.0209 32.6786 7.25921 26.9094 7.25922 19.7927Z" />
                </g>
                <g filter={ref('filter1_f')}>
                    <ellipse
                        cx="20.0496"
                        cy="20.2413"
                        fill="#3186FF"
                        rx="5.39634"
                        ry="2.83537"
                        transform="rotate(24.4473 20.0496 20.2413)"
                    />
                </g>
                <g filter={ref('filter2_f')}>
                    <ellipse
                        cx="33.3538"
                        cy="18.2155"
                        fill="#3186FF"
                        rx="7.43918"
                        ry="3.09357"
                    />
                </g>
                <g filter={ref('filter3_f')}>
                    <ellipse
                        cx="25.2744"
                        cy="16.2195"
                        fill="#FF4641"
                        rx="7.40854"
                        ry="2.37805"
                    />
                </g>
                <g filter={ref('filter4_f')}>
                    <ellipse
                        cx="29.5427"
                        cy="12.9268"
                        fill="#FF5B8B"
                        rx="7.40854"
                        ry="2.37805"
                    />
                </g>
                <g filter={ref('filter5_f')}>
                    <ellipse
                        cx="24.4817"
                        cy="19.878"
                        fill="#3186FF"
                        rx="8.5061"
                        ry="3.10976"
                    />
                </g>
                <g filter={ref('filter6_f')}>
                    <ellipse
                        cx="25.1842"
                        cy="14.0197"
                        fill="#FF4641"
                        rx="4.53882"
                        ry="2.37805"
                        transform="rotate(-28.6599 25.1842 14.0197)"
                    />
                </g>
            </g>
            <defs>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="29.772"
                    id={id('filter0_f')}
                    width="29.7381"
                    x="5.25922"
                    y="4.90668"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
                <clipPath id={id('paint0_angular_clip_path')}>
                    <path d="M7.25922 19.7927C7.25922 12.6759 13.0209 6.90668 20.1283 6.90668C27.2357 6.90668 32.9973 12.6759 32.9973 19.7927C32.9973 26.9094 27.2357 32.6786 20.1283 32.6786C13.0209 32.6786 7.25921 26.9094 7.25922 19.7927Z" />
                </clipPath>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="10.8265"
                    id={id('filter1_f')}
                    width="14.1038"
                    x="12.9977"
                    y="14.828"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="10.1871"
                    id={id('filter2_f')}
                    width="18.8784"
                    x="23.9146"
                    y="13.1219"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="8.7561"
                    id={id('filter3_f')}
                    width="18.8171"
                    x="15.8659"
                    y="11.8415"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="8.7561"
                    id={id('filter4_f')}
                    width="18.8171"
                    x="20.1341"
                    y="8.54878"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="10.2195"
                    id={id('filter5_f')}
                    width="21.0122"
                    x="13.9756"
                    y="14.7683"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
                <filter
                    colorInterpolationFilters="sRGB"
                    filterUnits="userSpaceOnUse"
                    height="10.0309"
                    id={id('filter6_f')}
                    width="12.2878"
                    x="19.0404"
                    y="9.00419"
                >
                    <feFlood floodOpacity="0" result="BackgroundImageFix" />
                    <feBlend
                        in="SourceGraphic"
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="shape"
                    />
                    <feGaussianBlur
                        result="effect1_foregroundBlur_1298_12516"
                        stdDeviation="1"
                    />
                </filter>
            </defs>
        </svg>
    );
};

/**
 * The logo of a sign-in method: the provider's for Google, Microsoft,
 * GitHub, Apple and LinkedIn, a fingerprint for a workspace's identity
 * provider (OpenID Connect, SAML, LDAP), nothing otherwise. Decorative: the
 * text next to it names the provider.
 */
export const ProviderLogo = ({ className, provider }: IProviderLogoProps) => {
    const kind = connectionKindOf(provider) ?? provider;
    const classes = cn('shrink-0', 'size-4', className);
    switch (kind) {
        case 'apple':
            return (
                <svg
                    aria-hidden
                    className={cn(classes, 'fill-black', 'dark:fill-white')}
                    viewBox="0 0 814 1000"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path d={APPLE} />
                </svg>
            );
        case 'github':
            return (
                <svg
                    aria-hidden
                    className={cn(classes, 'fill-black', 'dark:fill-white')}
                    viewBox="0 0 98 96"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path d={GITHUB} />
                </svg>
            );
        case 'google':
            return <GoogleLogo className={classes} />;
        case 'ldap':
        case 'oidc':
        case 'saml':
            return <Fingerprint aria-hidden className={classes} />;
        case 'linkedin':
            return (
                <svg
                    aria-hidden
                    className={classes}
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                    <rect height="12" width="4" x="2" y="9" />
                    <circle cx="4" cy="4" r="2" />
                </svg>
            );
        case 'microsoft':
            return (
                <svg
                    aria-hidden
                    className={classes}
                    viewBox="0 0 21 21"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <rect fill="#f25022" height="9" width="9" x="1" y="1" />
                    <rect fill="#00a4ef" height="9" width="9" x="1" y="11" />
                    <rect fill="#7fba00" height="9" width="9" x="11" y="1" />
                    <rect fill="#ffb900" height="9" width="9" x="11" y="11" />
                </svg>
            );
        default:
            return null;
    }
};
