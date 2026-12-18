import { type ReactNode, useMemo } from 'react';

import type {
    IntegrationsPreviewOutput,
    IntegrationsPreviewOutputCategoriesEnum,
    IntegrationsPreviewOutputPricingEnum,
    IntegrationsScreenshotOutput,
} from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink } from 'lucide-react';

/**
 * What an integration's manifest tells about it, beside its access: who
 * publishes it, its terms, license, help and catalog fields. A preview and
 * an added integration both carry it.
 */
export type Listing = Pick<
    IntegrationsPreviewOutput,
    | 'categories'
    | 'changelog_url'
    | 'data_location'
    | 'documentation_url'
    | 'license'
    | 'pricing'
    | 'privacy_url'
    | 'publisher'
    | 'screenshots'
    | 'source_url'
    | 'summary'
    | 'support'
    | 'terms_url'
>;

/**
 * A link out, in a new tab, its icon after its text; a `mailto:` one opens
 * the mail app instead.
 */
export function OutLink({
    children,
    className,
    href,
}: {
    children: ReactNode;
    className?: string;
    href: string;
}) {
    if (href.startsWith('mailto:')) {
        return (
            <a
                className={cn('hover:underline', 'min-w-0', className)}
                href={href}
            >
                {children}
            </a>
        );
    }
    return (
        <a
            className={cn(
                'gap-1',
                'hover:underline',
                'inline-flex',
                'items-center',
                'min-w-0',

                className,
            )}
            href={href}
            rel="noopener noreferrer"
            target="_blank"
        >
            <span className={cn('truncate')}>{children}</span>
            <ExternalLink aria-hidden className={cn('shrink-0', 'size-3.5')} />
        </a>
    );
}

/** A mail link, its address shown unless a label is given. */
function MailLink({
    children,
    email,
}: {
    children?: ReactNode;
    email: string;
}) {
    return (
        <a
            className={cn('break-all', 'hover:underline')}
            href={`mailto:${email}`}
        >
            {children ?? email}
        </a>
    );
}

/** A label and its value, in a details list. */
function Row({ children, label }: { children: ReactNode; label: string }) {
    return (
        <>
            <dt className={cn('text-muted-foreground')}>{label}</dt>
            <dd className={cn('min-w-0')}>{children}</dd>
        </>
    );
}

/** The name of a category, in the user's language. */
function useCategoryLabel() {
    const { __p } = useI18N();
    return (category: IntegrationsPreviewOutputCategoriesEnum): string => {
        switch (category) {
            case 'analytics':
                return __p('integration-category', 'Analytics');
            case 'automation':
                return __p('integration-category', 'Automation');
            case 'communication':
                return __p('integration-category', 'Communication');
            case 'developer_tools':
                return __p('integration-category', 'Developer tools');
            case 'productivity':
                return __p('integration-category', 'Productivity');
            case 'project_management':
                return __p('integration-category', 'Project management');
            default:
                return __p('integration-category', 'Other');
        }
    };
}

/** What an integration costs, in the user's language. */
function usePricingLabel() {
    const { __p } = useI18N();
    return (pricing: IntegrationsPreviewOutputPricingEnum): string => {
        switch (pricing) {
            case 'free':
                return __p('integration-pricing', 'Free');
            case 'freemium':
                return __p('integration-pricing', 'Freemium');
            default:
                return __p('integration-pricing', 'Paid');
        }
    };
}

/**
 * Country names for ISO 3166-1 alpha-2 codes, in the user's language, as
 * one list ("France and Germany"); a code the browser doesn't know shown as
 * is.
 */
function useCountryList(codes: string[]): string {
    const { locale } = useI18N();
    const lang = locale?.code?.replace('_', '-');
    return useMemo(() => {
        if (!codes.length) return '';
        let names: Intl.DisplayNames | null = null;
        try {
            names = new Intl.DisplayNames(lang, { type: 'region' });
        } catch {
            // An unknown language: the codes, as is.
        }
        const list = codes.map((code) => {
            try {
                return names?.of(code.toUpperCase()) ?? code;
            } catch {
                return code;
            }
        });
        return new Intl.ListFormat(lang, {
            style: 'long',
            type: 'conjunction',
        }).format(list);
    }, [codes, lang]);
}

/** The categories and pricing of an integration, as small tags. */
export function IntegrationTags({
    listing,
}: {
    listing: Pick<Listing, 'categories' | 'pricing'>;
}) {
    const category = useCategoryLabel();
    const pricing = usePricingLabel();
    if (!listing.categories.length && !listing.pricing) return null;
    return (
        <ul
            className={cn('flex', 'flex-wrap', 'gap-1.5')}
            data-slot="integration-tags"
        >
            {listing.categories.map((c) => (
                <li key={c}>
                    <Badge data-category={c} variant="secondary">
                        {category(c)}
                    </Badge>
                </li>
            ))}
            {listing.pricing && (
                <li>
                    <Badge data-pricing={listing.pricing} variant="outline">
                        {pricing(listing.pricing)}
                    </Badge>
                </li>
            )}
        </ul>
    );
}

/**
 * The rows of an integration's listing, for a details list (`dl`): its
 * publisher, license, data location, help, documentation and changelog;
 * with `legal`, its terms and privacy policy too. Rows without a value are
 * left out: an integration added before manifests had to tell lacks some.
 */
export function IntegrationListingRows({
    legal = false,
    listing,
}: {
    legal?: boolean;
    listing: Listing;
}) {
    const { __, __p } = useI18N();
    const countries = useCountryList(listing.data_location);
    const { publisher, support } = listing;
    return (
        <>
            {publisher && (
                <Row label={__('Publisher')}>
                    <span
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-2',
                            'items-center',
                        )}
                        data-slot="integration-publisher"
                    >
                        {publisher.url ? (
                            <OutLink href={publisher.url}>
                                {publisher.name}
                            </OutLink>
                        ) : (
                            <span>{publisher.name}</span>
                        )}
                        {publisher.email && (
                            <MailLink email={publisher.email}>
                                {__p('integration-publisher', 'Contact')}
                            </MailLink>
                        )}
                    </span>
                </Row>
            )}
            <Row label={__('License')}>
                <span data-slot="integration-license">
                    {listing.license ? (
                        listing.source_url ? (
                            <OutLink href={listing.source_url}>
                                {listing.license}
                            </OutLink>
                        ) : (
                            listing.license
                        )
                    ) : (
                        __p('integration-license', 'Proprietary')
                    )}
                </span>
            </Row>
            {countries && (
                <Row label={__('Data stored in')}>
                    <span data-slot="integration-data-location">
                        {countries}
                    </span>
                </Row>
            )}
            {(support?.url || support?.email) && (
                <Row label={__p('integration-link', 'Support')}>
                    <span
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-0.5',
                            'items-start',
                        )}
                        data-slot="integration-support"
                    >
                        {support.url && (
                            <OutLink href={support.url}>{support.url}</OutLink>
                        )}
                        {support.email && <MailLink email={support.email} />}
                    </span>
                </Row>
            )}
            {listing.documentation_url && (
                <Row label={__p('integration-link', 'Documentation')}>
                    <OutLink href={listing.documentation_url}>
                        {listing.documentation_url}
                    </OutLink>
                </Row>
            )}
            {listing.changelog_url && (
                <Row label={__p('integration-link', 'Changelog')}>
                    <OutLink href={listing.changelog_url}>
                        {listing.changelog_url}
                    </OutLink>
                </Row>
            )}
            {legal && listing.terms_url && (
                <Row label={__('Terms of service')}>
                    <OutLink href={listing.terms_url}>
                        {listing.terms_url}
                    </OutLink>
                </Row>
            )}
            {legal && listing.privacy_url && (
                <Row label={__('Privacy policy')}>
                    <OutLink href={listing.privacy_url}>
                        {listing.privacy_url}
                    </OutLink>
                </Row>
            )}
        </>
    );
}

/**
 * Links to an integration's terms of service and privacy policy, on one
 * line; nothing when its manifest names neither.
 */
export function IntegrationLegalLinks({
    className,
    listing,
}: {
    className?: string;
    listing: Pick<Listing, 'privacy_url' | 'terms_url'>;
}) {
    const { __ } = useI18N();
    if (!listing.terms_url && !listing.privacy_url) return null;
    return (
        <p
            className={cn(
                'flex',
                'flex-wrap',
                'gap-x-4',
                'gap-y-1',
                'text-muted-foreground',
                'text-xs',

                className,
            )}
            data-slot="integration-legal"
        >
            {listing.terms_url && (
                <OutLink href={listing.terms_url}>
                    {__('Terms of service')}
                </OutLink>
            )}
            {listing.privacy_url && (
                <OutLink href={listing.privacy_url}>
                    {__('Privacy policy')}
                </OutLink>
            )}
        </p>
    );
}

/**
 * An integration's screenshots, as a small gallery that scrolls sideways,
 * each opening in full in a new tab. They come from the integration's own
 * server (the API doesn't proxy them): only shown where an admin looks at
 * the integration, and loaded lazily, without a referrer.
 */
export function IntegrationScreenshots({
    screenshots,
}: {
    screenshots: IntegrationsScreenshotOutput[];
}) {
    const { __ } = useI18N();
    if (!screenshots.length) return null;
    return (
        <section className={cn('flex', 'flex-col', 'gap-2')}>
            <h3 className={cn('font-medium', 'text-sm')}>
                {__('Screenshots')}
            </h3>
            <ul
                className={cn(
                    'flex',
                    'gap-3',
                    'overflow-x-auto',
                    'pb-1',
                    'snap-x',
                )}
                data-slot="integration-screenshots"
            >
                {screenshots.map((shot, index) => (
                    <li
                        className={cn('shrink-0', 'snap-start', 'w-56')}
                        key={shot.url}
                    >
                        <figure className={cn('flex', 'flex-col', 'gap-1')}>
                            <a
                                className={cn(
                                    'block',
                                    'border',
                                    'overflow-hidden',
                                    'rounded-md',
                                )}
                                href={shot.url}
                                rel="noopener noreferrer"
                                target="_blank"
                            >
                                <img
                                    alt={
                                        shot.caption ||
                                        __(
                                            'Screenshot %d of %d',
                                            index + 1,
                                            screenshots.length,
                                        )
                                    }
                                    className={cn(
                                        'aspect-video',
                                        'bg-muted',
                                        'object-cover',
                                        'w-full',
                                    )}
                                    decoding="async"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    src={shot.url}
                                />
                            </a>
                            {shot.caption && (
                                <figcaption
                                    className={cn(
                                        'line-clamp-2',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {shot.caption}
                                </figcaption>
                            )}
                        </figure>
                    </li>
                ))}
            </ul>
        </section>
    );
}
