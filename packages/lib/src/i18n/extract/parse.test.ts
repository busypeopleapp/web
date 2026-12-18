import { extractFromSource } from '@busypeople/lib/i18n/extract/parse';
import { DEFAULT_DOMAIN } from '@busypeople/lib/i18n/extract/types';

import { describe, it } from 'vitest';

const IMPORT_GETTEXT = 'import Gettext from "@busypeople/lib/i18n/gettext";\n';
const IMPORT_I18N = 'import useI18N from "@busypeople/ui/hooks/i18n/use";\n';

function src(code: string): string {
    return IMPORT_GETTEXT + code;
}

function i18n(code: string): string {
    return IMPORT_I18N + code;
}

describe.concurrent('@busypeople/lib/i18n/extract/parse', () => {
    describe.concurrent('Get()', () => {
        it.concurrent('extracts a simple string literal', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.Get("Hello");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
        });

        it.concurrent('extracts from _() alias', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('i18n._("Welcome");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Welcome');
        });

        it.concurrent('works with any receiver name', ({ expect }) => {
            const source = [
                'foo.Get("a");',
                'bar.baz.Get("b");',
                'this.gt.Get("c");',
            ].join('\n');
            const entries = extractFromSource('test.ts', src(source));
            expect(entries).toHaveLength(3);
        });

        it.concurrent('records correct line numbers', ({ expect }) => {
            const source = src('\n\ngt.Get("line4");');
            const entries = extractFromSource('test.ts', source);
            expect(entries[0].references[0].line).toBe(4);
        });
    });

    describe.concurrent('GetC()', () => {
        it.concurrent('extracts context and msgid', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetC("menu", "File");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgctxt).toBe('menu');
            expect(entries[0].msgid).toBe('File');
        });
    });

    describe.concurrent('GetN()', () => {
        it.concurrent('extracts msgid and msgidPlural', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetN("One item", "%d items", count);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('One item');
            expect(entries[0].msgidPlural).toBe('%d items');
        });
    });

    describe.concurrent('GetCN()', () => {
        it.concurrent('extracts context, msgid and plural', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetCN("cart", "%d item", "%d items", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgctxt).toBe('cart');
            expect(entries[0].msgid).toBe('%d item');
            expect(entries[0].msgidPlural).toBe('%d items');
        });
    });

    describe.concurrent('GetD()', () => {
        it.concurrent('extracts domain and msgid', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetD("admin", "Dashboard");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgid).toBe('Dashboard');
        });
    });

    describe.concurrent('GetDC()', () => {
        it.concurrent('extracts domain, context and msgid', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetDC("admin", "nav", "Home");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgctxt).toBe('nav');
            expect(entries[0].msgid).toBe('Home');
        });
    });

    describe.concurrent('GetDN()', () => {
        it.concurrent('extracts domain, msgid and plural', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetDN("admin", "One user", "%d users", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgid).toBe('One user');
            expect(entries[0].msgidPlural).toBe('%d users');
        });
    });

    describe.concurrent('GetDCN()', () => {
        it.concurrent('extracts all fields', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetDCN("admin", "nav", "One tab", "%d tabs", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgctxt).toBe('nav');
            expect(entries[0].msgid).toBe('One tab');
            expect(entries[0].msgidPlural).toBe('%d tabs');
        });
    });

    describe.concurrent('template literals', () => {
        it.concurrent(
            'extracts no-substitution template literals',
            ({ expect }) => {
                const entries = extractFromSource(
                    'test.ts',
                    src('gt.Get(`Hello`);'),
                );
                expect(entries).toHaveLength(1);
                expect(entries[0].msgid).toBe('Hello');
            },
        );

        it.concurrent(
            'skips template literals with interpolations',
            ({ expect }) => {
                const entries = extractFromSource(
                    'test.ts',
                    src('gt.Get(`Hello ${name}`);'),
                );
                expect(entries).toHaveLength(0);
            },
        );
    });

    describe.concurrent('TSX', () => {
        it.concurrent('extracts from JSX expressions', ({ expect }) => {
            const source =
                'function App() { return <div>{gt.Get("Hello")}</div>; }';
            const entries = extractFromSource('test.tsx', src(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
        });
    });

    describe.concurrent('import detection', () => {
        it.concurrent('skips files without Gettext import', ({ expect }) => {
            const entries = extractFromSource('test.ts', 'gt.Get("Hello");');
            expect(entries).toHaveLength(0);
        });

        it.concurrent('detects named import { Gettext }', ({ expect }) => {
            const source =
                'import { Gettext } from "@busypeople/lib/i18n/gettext";\ngt.Get("Hello");';
            const entries = extractFromSource('test.ts', source);
            expect(entries).toHaveLength(1);
        });

        it.concurrent(
            'detects default import from relative path',
            ({ expect }) => {
                const source =
                    'import Gettext from "../gettext";\ngt.Get("Hello");';
                const entries = extractFromSource('test.ts', source);
                expect(entries).toHaveLength(1);
            },
        );

        it.concurrent(
            'ignores imports from non-gettext modules',
            ({ expect }) => {
                const source = 'import Foo from "some-lib";\nfoo.Get("Hello");';
                const entries = extractFromSource('test.ts', source);
                expect(entries).toHaveLength(0);
            },
        );
    });

    describe.concurrent('edge cases', () => {
        it.concurrent('skips dynamic arguments', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.Get(variable);'),
            );
            expect(entries).toHaveLength(0);
        });

        it.concurrent('skips bare function calls', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('Get("not a method call");'),
            );
            expect(entries).toHaveLength(0);
        });

        it.concurrent('skips unknown methods', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetX("unknown");'),
            );
            expect(entries).toHaveLength(0);
        });

        it.concurrent('handles multiple calls in one file', ({ expect }) => {
            const source = [
                'gt.Get("a");',
                'gt.Get("b");',
                'gt.GetC("ctx", "c");',
            ].join('\n');
            const entries = extractFromSource('test.ts', src(source));
            expect(entries).toHaveLength(3);
        });

        it.concurrent('records file path in references', ({ expect }) => {
            const entries = extractFromSource(
                'src/components/Header.tsx',
                src('gt.Get("test");'),
            );
            expect(entries[0].references[0].file).toBe(
                'src/components/Header.tsx',
            );
        });
    });

    describe.concurrent('i18n context functions', () => {
        it.concurrent('extracts __()', ({ expect }) => {
            const entries = extractFromSource('test.ts', i18n('__("Hello");'));
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
        });

        it.concurrent('extracts gettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('gettext("Hello");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
        });

        it.concurrent('extracts __n() with plural', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('__n("One item", "%d items", count);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('One item');
            expect(entries[0].msgidPlural).toBe('%d items');
        });

        it.concurrent('extracts __p() with context', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('__p("menu", "File");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgctxt).toBe('menu');
            expect(entries[0].msgid).toBe('File');
        });

        it.concurrent(
            'extracts __np() with context and plural',
            ({ expect }) => {
                const entries = extractFromSource(
                    'test.ts',
                    i18n('__np("cart", "%d item", "%d items", n);'),
                );
                expect(entries).toHaveLength(1);
                expect(entries[0].msgctxt).toBe('cart');
                expect(entries[0].msgid).toBe('%d item');
                expect(entries[0].msgidPlural).toBe('%d items');
            },
        );

        it.concurrent('extracts __d() with domain', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('__d("admin", "Dashboard");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgid).toBe('Dashboard');
        });

        it.concurrent(
            'extracts __dp() with domain and context',
            ({ expect }) => {
                const entries = extractFromSource(
                    'test.ts',
                    i18n('__dp("admin", "nav", "Home");'),
                );
                expect(entries).toHaveLength(1);
                expect(entries[0].domain).toBe('admin');
                expect(entries[0].msgctxt).toBe('nav');
                expect(entries[0].msgid).toBe('Home');
            },
        );

        it.concurrent(
            'extracts __dn() with domain and plural',
            ({ expect }) => {
                const entries = extractFromSource(
                    'test.ts',
                    i18n('__dn("admin", "One user", "%d users", n);'),
                );
                expect(entries).toHaveLength(1);
                expect(entries[0].domain).toBe('admin');
                expect(entries[0].msgid).toBe('One user');
                expect(entries[0].msgidPlural).toBe('%d users');
            },
        );

        it.concurrent('extracts __dnp() with all fields', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('__dnp("admin", "nav", "One tab", "%d tabs", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgctxt).toBe('nav');
            expect(entries[0].msgid).toBe('One tab');
            expect(entries[0].msgidPlural).toBe('%d tabs');
        });

        it.concurrent('extracts dgettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('dgettext("admin", "Dashboard");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgid).toBe('Dashboard');
        });

        it.concurrent('extracts ngettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('ngettext("One item", "%d items", count);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('One item');
            expect(entries[0].msgidPlural).toBe('%d items');
        });

        it.concurrent('extracts pgettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('pgettext("menu", "File");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgctxt).toBe('menu');
            expect(entries[0].msgid).toBe('File');
        });

        it.concurrent('extracts dpgettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('dpgettext("admin", "nav", "Home");'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgctxt).toBe('nav');
            expect(entries[0].msgid).toBe('Home');
        });

        it.concurrent('extracts dngettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('dngettext("admin", "One user", "%d users", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgid).toBe('One user');
            expect(entries[0].msgidPlural).toBe('%d users');
        });

        it.concurrent('extracts npgettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('npgettext("cart", "%d item", "%d items", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].msgctxt).toBe('cart');
            expect(entries[0].msgid).toBe('%d item');
            expect(entries[0].msgidPlural).toBe('%d items');
        });

        it.concurrent('extracts dnpgettext()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('dnpgettext("admin", "nav", "One tab", "%d tabs", n);'),
            );
            expect(entries).toHaveLength(1);
            expect(entries[0].domain).toBe('admin');
            expect(entries[0].msgctxt).toBe('nav');
            expect(entries[0].msgid).toBe('One tab');
            expect(entries[0].msgidPlural).toBe('%d tabs');
        });

        it.concurrent('handles multiple calls in one file', ({ expect }) => {
            const source = [
                '__("a");',
                '__p("ctx", "b");',
                '__n("one", "many", n);',
            ].join('\n');
            const entries = extractFromSource('test.ts', i18n(source));
            expect(entries).toHaveLength(3);
        });

        it.concurrent('extracts from JSX expressions', ({ expect }) => {
            const source =
                'function App() { return <div>{__("Hello")}</div>; }';
            const entries = extractFromSource('test.tsx', i18n(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].msgid).toBe('Hello');
        });

        it.concurrent('skips dynamic arguments', ({ expect }) => {
            const entries = extractFromSource('test.ts', i18n('__(variable);'));
            expect(entries).toHaveLength(0);
        });

        it.concurrent('skips unknown function names', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('__x("unknown");'),
            );
            expect(entries).toHaveLength(0);
        });
    });

    describe.concurrent('default domain', () => {
        it.concurrent('assigns default domain to Get() calls', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.Get("Hello");'),
            );
            expect(entries[0].domain).toBe(DEFAULT_DOMAIN);
        });

        it.concurrent('assigns default domain to __() calls', ({ expect }) => {
            const entries = extractFromSource('test.ts', i18n('__("Hello");'));
            expect(entries[0].domain).toBe(DEFAULT_DOMAIN);
        });

        it.concurrent('preserves explicit domain from GetD()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                src('gt.GetD("admin", "Dashboard");'),
            );
            expect(entries[0].domain).toBe('admin');
        });

        it.concurrent('preserves explicit domain from __d()', ({ expect }) => {
            const entries = extractFromSource(
                'test.ts',
                i18n('__d("admin", "Dashboard");'),
            );
            expect(entries[0].domain).toBe('admin');
        });
    });

    describe.concurrent('i18n import detection', () => {
        it.concurrent('skips files without i18n import', ({ expect }) => {
            const entries = extractFromSource('test.ts', '__("Hello");');
            expect(entries).toHaveLength(0);
        });

        it.concurrent('detects named import { useI18N }', ({ expect }) => {
            const source =
                'import { useI18N } from "@busypeople/ui/hooks/i18n";\n__("Hello");';
            const entries = extractFromSource('test.ts', source);
            expect(entries).toHaveLength(1);
        });

        it.concurrent(
            'detects default import from relative path',
            ({ expect }) => {
                const source =
                    'import useI18N from "@/hooks/i18n/use";\n__("Hello");';
                const entries = extractFromSource('test.ts', source);
                expect(entries).toHaveLength(1);
            },
        );

        it.concurrent(
            'does not match i18n direct calls in Gettext-only files',
            ({ expect }) => {
                const entries = extractFromSource(
                    'test.ts',
                    src('__("Hello");'),
                );
                expect(entries).toHaveLength(0);
            },
        );
    });

    describe.concurrent('@gettext annotations', () => {
        it.concurrent('extracts @gettext: comment', ({ expect }) => {
            const source = [
                '// @gettext: Greeting shown on homepage',
                '__("Hello");',
            ].join('\n');
            const entries = extractFromSource('test.ts', i18n(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].comment).toBe('Greeting shown on homepage');
        });

        it.concurrent('joins multiple @gettext: lines', ({ expect }) => {
            const source = [
                '// @gettext: first part',
                '// @gettext: second part',
                '__("Multi");',
            ].join('\n');
            const entries = extractFromSource('test.ts', i18n(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].comment).toBe('first part second part');
        });

        it.concurrent('extracts @gettext-flags:', ({ expect }) => {
            const source = [
                '// @gettext-flags: c-format',
                '__("Hello %s");',
            ].join('\n');
            const entries = extractFromSource('test.ts', i18n(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].flags).toEqual(['c-format']);
        });

        it.concurrent(
            'extracts multiple comma-separated flags',
            ({ expect }) => {
                const source = [
                    '// @gettext-flags: c-format, no-wrap',
                    '__("Hello %s");',
                ].join('\n');
                const entries = extractFromSource('test.ts', i18n(source));
                expect(entries).toHaveLength(1);
                expect(entries[0].flags).toEqual(['c-format', 'no-wrap']);
            },
        );

        it.concurrent(
            'extracts both comment and flags together',
            ({ expect }) => {
                const source = [
                    '// @gettext: %s is the user name',
                    '// @gettext-flags: c-format',
                    '__("Hello %s");',
                ].join('\n');
                const entries = extractFromSource('test.ts', i18n(source));
                expect(entries).toHaveLength(1);
                expect(entries[0].comment).toBe('%s is the user name');
                expect(entries[0].flags).toEqual(['c-format']);
            },
        );

        it.concurrent('does not attach regular comments', ({ expect }) => {
            const source = [
                '// this is a regular comment',
                '__("NoComment");',
            ].join('\n');
            const entries = extractFromSource('test.ts', i18n(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].comment).toBeUndefined();
            expect(entries[0].flags).toBeUndefined();
        });

        it.concurrent('works with Gettext method calls', ({ expect }) => {
            const source = [
                '// @gettext: Admin greeting',
                'gt.Get("Hello admin");',
            ].join('\n');
            const entries = extractFromSource('test.ts', src(source));
            expect(entries).toHaveLength(1);
            expect(entries[0].comment).toBe('Admin greeting');
        });

        it.concurrent('works inside ternary expressions', ({ expect }) => {
            const source = [
                'const x = cond',
                '    ? __("A")',
                '    : // @gettext: %s is the name',
                '      __("B %s", name);',
            ].join('\n');
            const entries = extractFromSource('test.tsx', i18n(source));
            const b = entries.find((e) => e.msgid === 'B %s');
            expect(b).toBeDefined();
            expect(b!.comment).toBe('%s is the name');
        });
    });
});
