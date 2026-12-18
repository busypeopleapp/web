---
name: i18n
description: Translations in this React monorepo. Covers the useI18N hook and its gettext functions (__, __n, __p, __np, __d…), sprintf placeholders, extracting strings with pnpm run update-locales, compiling with the @busypeople/locales compile script, and the .po/.pot/.ts files in packages/locales. Use when adding or changing any user-facing text in a .tsx file (short labels such as Title or On may already be translated with another meaning and need a __p context), when writing the product name (always BusyPeople), when packages/locales files change, when adding a locale, or when asked to update translations.
---

# i18n

## Writing translatable strings

- Get the functions from the hook: `const { __, __n, __p } = useI18N();` with `useI18N` from `@busypeople/ui/hooks/i18n/use`.
- Pass **string literals only**. The extractor reads the source statically, so a variable or constant never reaches the catalog.
- Pick the function by need:

| Function | Use for                                  | Example                                     |
|----------|------------------------------------------|---------------------------------------------|
| `__`     | Plain message                            | `__('Save')`                                |
| `__p`    | Same text, different meaning             | `__p('verb', 'Archive')`                    |
| `__n`    | Plurals                                  | `__n('%d item', '%d items', count, count)`  |
| `__np`   | Plurals with context                     | `__np('tasks', '%d left', '%d left', n, n)` |
| `__d…`   | Another domain (`__dp`, `__dn`, `__dnp`) | Rare: only for strings outside `default`    |

- Interpolate with `sprintf` placeholders as trailing arguments: `__('Welcome, %s!', name)`. Never concatenate translated fragments.
- The long names (`gettext`, `ngettext`, `pgettext`…) are aliases of the same functions.

## Product name

Write it **BusyPeople**: one word, both capitals, in English and in every translation (`Aller sur BusyPeople`, `Clé de récupération BusyPeople`). Never "Busy People", "Busypeople" or "busypeople" in a text. The same goes for anything a person reads outside the catalogs: `<title>` in the HTML files, `aria-label`, the browser tab title, docs and READMEs.

Identifiers stay lowercase: the `@busypeople/*` packages, domains (`busypeople.app`), file names (`busypeople-settings.toml`) and config keys.

Before finishing, look for strays: `git grep -nI "Busy People"`.

## Short strings can carry another screen's meaning

A msgid without context has **one translation for the whole app**. Short labels (`Title`, `On`, `Previous`, `Next`, `Open`, `Close`, `Order`, `Free`…) are often translated already, for a meaning that isn't yours. `Title` meant a person's title on the admin user form, so it read "Civilité" on a calendar event. `On` meant a switch's state ("Activé"), not "on Mondays". `Previous` and `Next` were feminine for chat attachments.

Before using `__()` for a word or two, look it up in `packages/locales/locales/fr_FR/default.po`. If it already exists, its `#:` references show where. If the existing translation doesn't fit your screen, or the word could mean several things, give it a context:

```tsx
label={__p('calendar-event', 'Title')}
aria-label={__p('calendar-period', 'Previous')}
```

- Name contexts in kebab case, for the feature and then the role (`calendar-event`, `calendar-repeat-month`, `chat-visibility`, `navigation-chats`), and add `__p` to the `useI18N()` destructuring.
- The same text needing different words in one screen means two contexts. For example, `calendar-repeat-weekdays` reads "Les" and `calendar-repeat-month` reads "Le".
- Never change the existing context-free entry: other screens rely on it.
- After `pnpm run update-locales`, the context entry is a new, empty `msgstr` (see below).

## Updating the catalogs

1. Extract: `pnpm run update-locales` (repo root). It scans `**/*.{ts,tsx}`, writes `packages/locales/locales/default.pot`, then merges it into every `.po` with `msgmerge`. Nothing is ever left fuzzy: an entry `msgmerge` would mark fuzzy (a text turned plural…) is emptied instead, to be translated for real. `en_US` is the language of the source texts: its catalog stays empty and its messages are the source texts.
2. Translate every new or emptied `msgstr ""` in each locale other than `en_US` (today `fr_FR/default.po`), in the same change: no text ships untranslated. Edit only the `msgstr` lines, never a `msgid`. A msgid split over several lines is one string: join its parts to find it. For French:
   - use the typographic apostrophe `’` and a space before `: ; ! ?`, as the existing entries do;
   - match the terms already in the catalog (espace de travail, forfait, réglage…): look them up before choosing a word;
   - keep the `%s` and `%d` placeholders, in an order that reads naturally.
   Check the catalog with `msgfmt -c -o /dev/null packages/locales/locales/fr_FR/default.po`.
3. Compile: `pnpm --filter @busypeople/locales compile` (`pnpm generate` runs it too). It writes `packages/locales/src/generated/<ll_CC>.ts` and `generated/list.ts`, which are gitignored.

## Never

- Edit or commit `packages/locales/src/generated/`: `compile` writes it. The locale modules `src/<ll_CC>.ts` are hand-written (metadata only) and import their messages from there.
- Add a `msgid` to a `.po` or `.pot` file by hand: run the extraction.

## Files

| Path                                          | What                                  |
|-----------------------------------------------|---------------------------------------|
| `packages/locales/locales/default.pot`        | Extracted template                    |
| `packages/locales/locales/<ll_CC>/default.po` | Translations, source of truth         |
| `packages/locales/src/<ll_CC>.ts`, `list.ts`  | Locale modules, imported by the UI    |
| `packages/locales/src/generated/`             | Compiled messages, gitignored         |
| `packages/lib/src/i18n/`                      | gettext runtime and the extractor     |
| `packages/ui/src/hooks/i18n/`                 | `I18NProvider`, `useI18N`, `docs.mdx` |

## New locale

`pnpm --filter @busypeople/locales create-locale <ll_CC>` creates `locales/<ll_CC>/` and `src/<ll_CC>.ts`; run `compile` afterwards. The locale scripts need gettext (`brew install gettext`).
