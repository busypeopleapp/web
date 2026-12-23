import { pageNumbers } from '@busypeople/lib/http/page-numbers';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronLeft, ChevronRight } from 'lucide-react';

interface IPaginationProps {
    /** How many pages there are. */
    count: number;
    onPageChange: (page: number) => void;
    /** The page shown, from 1. */
    page: number;
}

/**
 * The pages of a list: previous, next, and the page numbers between them
 * (the first, the last and those around the current one). Nothing for a
 * single page.
 */
function Pagination({ count, onPageChange, page }: IPaginationProps) {
    const { __, __p } = useI18N();
    if (count <= 1) return null;
    return (
        <nav
            aria-label={__p('pagination', 'Pages')}
            className={cn(
                'flex',
                'flex-wrap',
                'gap-1',
                'items-center',
                'justify-center',
            )}
            data-slot="pagination"
        >
            <Button
                aria-label={__('Previous page')}
                disabled={page <= 1}
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => onPageChange(page - 1)}
            >
                <ChevronLeft aria-hidden />
                <span className={cn('hidden', 'sm:inline')}>
                    {__p('pagination', 'Previous')}
                </span>
            </Button>
            {pageNumbers(page, count).map((number, i) =>
                number === null ? (
                    <span
                        aria-hidden
                        className={cn(
                            'px-1',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        key={`gap-${i}`}
                    >
                        …
                    </span>
                ) : (
                    <Button
                        aria-current={number === page ? 'page' : undefined}
                        aria-label={__('Page %d', number)}
                        className={cn('min-w-8', 'px-2', 'tabular-nums')}
                        key={number}
                        size="sm"
                        type="button"
                        variant={number === page ? 'outline' : 'ghost'}
                        onClick={() => {
                            if (number !== page) onPageChange(number);
                        }}
                    >
                        {number}
                    </Button>
                ),
            )}
            <Button
                aria-label={__('Next page')}
                disabled={page >= count}
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => onPageChange(page + 1)}
            >
                <span className={cn('hidden', 'sm:inline')}>
                    {__p('pagination', 'Next')}
                </span>
                <ChevronRight aria-hidden />
            </Button>
        </nav>
    );
}

export { Pagination };
