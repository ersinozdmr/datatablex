# @datatablex/core

## 0.3.1

No changes in this release.

## 0.3.0

### Minor Changes

- 39f5363: Add the experimental `DataSource.peek(query)`: a source that keeps a cache can return the rows it already holds, and the table shows them before the first paint instead of flashing empty, then refreshes them with `fetch` in the background.
- 0919698: A custom `DataSource.requestExport` can answer `{ queued: true }` when its server produces the file in the background: `exportData` resolves with the new `"queued"` outcome, no download starts, and `<DataTable>` shows the new `exportQueued` locale text. The new column option `exportField` names the backend field the server export uses for a column with a function `accessor`.

## 0.2.1

No changes in this release.

## 0.2.0

No changes in this release.

## 0.1.0

Initial release.
