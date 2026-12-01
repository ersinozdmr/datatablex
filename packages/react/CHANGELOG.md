# @datatablex/react

## 0.2.1

### Patch Changes

- c792a7e: `writeEntries` (`@datatablex/react/filter-model`) no longer drops a complete rule without a trace. When a rule's field has no column among the given columns, or its column cannot be filtered right now (for example an enum column without options before the endpoint meta arrives, or after its server options failed to load), it logs a warning in development mode; half-finished rules are still skipped silently. The new `compileEntries(entries, columns)` returns the same tree as `writeEntries` together with the rules that were left out and the reason (`"incomplete"`, `"unknownField"` or `"notFilterable"`). The README now says to pass `table.columns` and to offer only the columns for which `ruleOperatorsFor` is not empty. `@datatablex/antd` is not affected: it never passes such a rule.
- @datatablex/core@0.2.1

## 0.2.0

### Patch Changes

- @datatablex/core@0.2.0

## 0.1.0

Initial release.
