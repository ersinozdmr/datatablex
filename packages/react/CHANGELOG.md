# @datatablex/react

## 0.3.1

### Patch Changes

- @datatablex/core@0.3.1

## 0.3.0

### Minor Changes

- 39f5363: Add the experimental `DataSource.peek(query)`: a source that keeps a cache can return the rows it already holds, and the table shows them before the first paint instead of flashing empty, then refreshes them with `fetch` in the background.
- 0919698: A custom `DataSource.requestExport` can answer `{ queued: true }` when its server produces the file in the background: `exportData` resolves with the new `"queued"` outcome, no download starts, and `<DataTable>` shows the new `exportQueued` locale text. The new column option `exportField` names the backend field the server export uses for a column with a function `accessor`.
- 13f0e4a: Saved views. `table.saveView()` stores the column state, filters, sorting, page size and densities under `tableId`, and the table opens with them on the next mount (the first query already carries the saved filters). `table.resetView()` returns to the defaults and deletes the saved view, and `table.savedView` exposes it. The new `viewStorage` option keeps views somewhere other than localStorage, for example per user on a server. A query in the URL wins over the saved query.

  **Behavior change:** column changes are no longer written to localStorage on every change. They are kept only when the view is saved. A column record written by an earlier version is read once as the saved view.

  **Behavior change:** the default `density` is now `"xsmall"` (it was `"middle"`). Pass `density="middle"` to keep the previous row height.

  `TableLimits` gains the optional `maxSortCount` from the endpoint meta, and a sort that arrives with more columns than it allows (for example from the URL) is cut to the first `maxSortCount` columns.

### Patch Changes

- Updated dependencies [39f5363]
- Updated dependencies [0919698]
  - @datatablex/core@0.3.0

## 0.2.1

### Patch Changes

- c792a7e: `writeEntries` (`@datatablex/react/filter-model`) no longer drops a complete rule without a trace. When a rule's field has no column among the given columns, or its column cannot be filtered right now (for example an enum column without options before the endpoint meta arrives, or after its server options failed to load), it logs a warning in development mode; half-finished rules are still skipped silently. The new `compileEntries(entries, columns)` returns the same tree as `writeEntries` together with the rules that were left out and the reason (`"incomplete"`, `"unknownField"` or `"notFilterable"`). The README now says to pass `table.columns` and to offer only the columns for which `ruleOperatorsFor` is not empty. `@datatablex/antd` is not affected: it never passes such a rule.
- @datatablex/core@0.2.1

## 0.2.0

### Patch Changes

- @datatablex/core@0.2.0

## 0.1.0

Initial release.
