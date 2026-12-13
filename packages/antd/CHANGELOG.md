# @datatablex/antd

## 0.3.1

### Patch Changes

- 961fa6e: The round header buttons take no room while they are hidden, so a narrow column keeps its whole width for the title; they show on hover and on keyboard focus, and a sorted column keeps its arrow. **Behavior change:** header titles stay on one line by default, cut with an ellipsis and with the full text as a tooltip. The new "Wrap header text" switch in the settings menu (`settings.headerWrap`) lets them wrap; the choice is saved with the view.

## 0.3.0

### Minor Changes

- 0e042d0: - A settings button in the toolbar (`settings`): row height (narrow `mini`, default `xsmall`, wide `compact`, or your own list through `settings.density`), fit to width, Save and Reset to defaults.
  - Column headers no longer open the menu on click. On hover, a round sort button appears right after the title (ascending, descending, off) and a round `⋮` button on the right opens the menu.
  - The round header buttons carry the `dtx-header-button` class (`HEADER_BUTTON_CLASS`) and read their colors from the `--dtx-header-icon-color`, `--dtx-header-icon-active-color` and `--dtx-header-button-hover-bg` CSS variables, with the theme tokens as fallback.
  - Shift+click on a header sort button (or a simple-mode header) adds the column to the current sort; the position of each sorted column is shown next to its arrow. The `maxSortCount` of the endpoint meta is respected, with the new `sortLimit` locale text beyond it.
  - `headerMode="simple"`: the whole header sorts and there is no menu or filtering. `filterBar={false}` selects it by default.
  - The "Add filter" button is hidden by default; rules are added from the header menu. `filterBar={{ addButton: true }}` shows it.
  - `toolbarExtra` puts your own content in the toolbar.
- 0919698: A custom `DataSource.requestExport` can answer `{ queued: true }` when its server produces the file in the background: `exportData` resolves with the new `"queued"` outcome, no download starts, and `<DataTable>` shows the new `exportQueued` locale text. The new column option `exportField` names the backend field the server export uses for a column with a function `accessor`.
- 13f0e4a: Saved views. `table.saveView()` stores the column state, filters, sorting, page size and densities under `tableId`, and the table opens with them on the next mount (the first query already carries the saved filters). `table.resetView()` returns to the defaults and deletes the saved view, and `table.savedView` exposes it. The new `viewStorage` option keeps views somewhere other than localStorage, for example per user on a server. A query in the URL wins over the saved query.

  **Behavior change:** column changes are no longer written to localStorage on every change. They are kept only when the view is saved. A column record written by an earlier version is read once as the saved view.

  **Behavior change:** the default `density` is now `"xsmall"` (it was `"middle"`). Pass `density="middle"` to keep the previous row height.

  `TableLimits` gains the optional `maxSortCount` from the endpoint meta, and a sort that arrives with more columns than it allows (for example from the URL) is cut to the first `maxSortCount` columns.

## 0.2.1

No changes in this release.

## 0.2.0

### Minor Changes

- e889847: Supports Ant Design 6 and drops Ant Design 5: the `antd` peer range is now `^6.0.0`. The components use the Ant Design 6 names (`Space` `orientation`, `Alert` `title`), and the `"middle"` density renders as the `"medium"` table size, which Ant Design 6 uses in place of `"middle"`; the `Density` values of `@datatablex/react` stay the same. On React 19 the `@ant-design/v5-patch-for-react-19` package is no longer needed.

## 0.1.0

Initial release.
