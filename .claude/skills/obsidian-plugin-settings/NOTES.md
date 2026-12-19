# Corrections and project notes for settings tabs (Obsidian 1.13 typings)

Checked against `node_modules/obsidian/obsidian.d.ts` (1.13.1) and the installed plugins.

- `type: 'list'` (1.13.0) takes `heading`, `items`, `emptyState`, `addItem: { name, action(el) }`,
  `onDelete(index)` (also Delete/Backspace) and `onReorder(oldIndex, newIndex)` (drag handles). There is
  no `addText`, `emptyText` or list-level `action`.
- An `action` item's callback is `action(el, index)`, not `action(index)`.
- `type: 'page'` (1.13.0): `{ name, desc, items | page: () => SettingPage, visible }`; `displayValue` and
  `status: 'warning' | null` since 1.13.1. Pages nest; names must be unique among siblings. Use a nested
  page per list entry for editing it (works on mobile, found by the settings search).
- `type: 'group'` `search: { placeholder, match }` since 1.13.1.
- Controls: `toggle | dropdown | text | textarea | number | slider | color | file | folder` (and `secret`
  in later typings). Every control takes `key`, `defaultValue`, `disabled`, `validate(v) => string | void`.
  Nested keys: override `getControlValue` / `setControlValue` (front-matter-title does this).
- After adding or removing items call `this.update()`; for `visible` / `disabled` only `refreshDomState()`.
- Use the definition key `desc`, not `description` (Pretty Properties gets this wrong).
- Do not mark list items `searchable: false` unless they are generated noise.
- Confirm destructive actions with `ConfirmationModal`; suggest values with `AbstractInputSuggest`.
