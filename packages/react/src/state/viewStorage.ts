import { isFilterGroup } from "@datatablex/core";
import type { FilterGroup, Sort } from "@datatablex/core";
import type { DataTableView, Density, ViewStorage } from "../types.js";
import { clearColumnStateRecord, readColumnStateRecord } from "./columnState.js";

const VIEW_STORAGE_PREFIX = "datatablex:view:";
const DENSITIES: ReadonlySet<string> = new Set<Density>(["mini", "xsmall", "compact", "small", "middle", "large"]);

/**
 * The default `ViewStorage`: one JSON record per `tableId` in localStorage.
 * localStorage may be unavailable or full (a private tab, a quota), so every
 * operation is best-effort: a failed read is "no saved view", a failed write
 * is reported by `saveView` rejecting.
 *
 * A table that was persisted by an earlier version (the column record that was
 * written on every change) has no view record yet: its column state is read
 * once as the saved view, and `clear` deletes that record too.
 */
export const localStorageViewStorage: ViewStorage = {
  load(tableId, { schemaVersion }) {
    try {
      const raw = window.localStorage.getItem(`${VIEW_STORAGE_PREFIX}${tableId}`);
      if (raw) return JSON.parse(raw) as DataTableView;
    } catch {
      return null;
    }
    const legacyColumns = readColumnStateRecord(tableId, schemaVersion);
    return Array.isArray(legacyColumns) ? { schemaVersion, columns: legacyColumns } : null;
  },
  save(tableId, view) {
    window.localStorage.setItem(`${VIEW_STORAGE_PREFIX}${tableId}`, JSON.stringify(view));
  },
  clear(tableId) {
    try {
      window.localStorage.removeItem(`${VIEW_STORAGE_PREFIX}${tableId}`);
    } catch {
      // see `load`
    }
    clearColumnStateRecord(tableId);
  },
};

/** The parts of a stored view that passed validation; anything malformed is dropped field by field, never the whole view. */
export interface ValidatedView {
  columns: unknown;
  filters: FilterGroup | null | undefined;
  sorting: Sort[] | undefined;
  pageSize: number | undefined;
  density: Density | undefined;
  headerDensity: Density | undefined;
  extras: Record<string, unknown> | undefined;
}

function isSort(value: unknown): value is Sort {
  if (!value || typeof value !== "object") return false;
  const { field, direction } = value as { field?: unknown; direction?: unknown };
  return typeof field === "string" && (direction === "asc" || direction === "desc");
}

function density(value: unknown): Density | undefined {
  return typeof value === "string" && DENSITIES.has(value) ? (value as Density) : undefined;
}

/**
 * A stored view comes from outside the program (a hand-edited localStorage
 * entry, an older version, a backend), so it is validated before it reaches
 * the state. A view of another `schemaVersion` is ignored as a whole: the
 * column set it describes may no longer exist.
 */
export function validateView(raw: unknown, schemaVersion: number): ValidatedView | null {
  if (!raw || typeof raw !== "object") return null;
  const view = raw as Record<string, unknown>;
  if (view.schemaVersion !== schemaVersion) return null;
  const filters = view.filters === null ? null : isFilterGroup(view.filters) ? (view.filters as FilterGroup) : undefined;
  const sorting = Array.isArray(view.sorting) && view.sorting.every(isSort) ? (view.sorting as Sort[]) : undefined;
  const pageSize = typeof view.pageSize === "number" && Number.isInteger(view.pageSize) && view.pageSize > 0 ? view.pageSize : undefined;
  const extras = view.extras && typeof view.extras === "object" && !Array.isArray(view.extras) ? (view.extras as Record<string, unknown>) : undefined;
  return {
    columns: Array.isArray(view.columns) ? view.columns : null,
    filters,
    sorting,
    pageSize,
    density: density(view.density),
    headerDensity: density(view.headerDensity),
    extras,
  };
}
