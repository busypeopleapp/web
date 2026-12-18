import {
    type ComponentType,
    createContext,
    type SVGProps,
    useContext,
    useEffect,
    useRef,
} from 'react';

/** Set once the user opened the palette (no tip; its setup step done). */
export const PALETTE_USED_KEY = 'palette.used';

/**
 * A choice of the palette: done when chosen, or a level of its own
 * (`children`), entered with → or ↵.
 */
export interface IPaletteAction {
    /** Levels shown lazily: computed when entered. */
    children?: () => IPaletteAction[];
    /**
     * A line of text under it, its matches between U+0002 and U+0003 (a
     * search excerpt).
     */
    excerpt?: string;
    icon?: ComponentType<SVGProps<SVGSVGElement>>;
    /** Unique among its siblings. */
    id: string;
    /** Other words it is found by. */
    keywords?: string[];
    label: string;
    /** A discreet state beside it ("Completed"). */
    marker?: string;
    meta?: string;
    run?: () => void;
}

/** What the page shown offers in the palette (the task page's actions). */
export interface IPageActions {
    actions: IPaletteAction[];
    /** What they apply to ("#128 Fix the login"). */
    context: string;
}

export interface IPaletteContext {
    /** Opens the palette, `query` typed in it (a prefix, for people). */
    open: (query?: string) => void;
    /** Reads the page's actions when the palette shows; null: none. */
    setPageActions: (read: (() => IPageActions | null) | null) => void;
}

export const PaletteContext = createContext<IPaletteContext>({
    open: () => undefined,
    setPageActions: () => undefined,
});

/** Opens the command palette. */
export function usePalette(): IPaletteContext {
    return useContext(PaletteContext);
}

/**
 * Offers `actions` in the palette while the page is shown (`>`): the
 * palette reads the latest ones when it shows, so they may change on every
 * render.
 */
export function usePaletteActions(actions: IPageActions | null): void {
    const { setPageActions } = usePalette();
    const latest = useRef(actions);
    useEffect(() => {
        latest.current = actions;
    });
    useEffect(() => {
        setPageActions(() => latest.current);
        return () => setPageActions(null);
    }, [setPageActions]);
}
