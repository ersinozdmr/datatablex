import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { DataSource, DataTableQuery, FilterGroup } from "@datatablex/core";
import { useDataTable } from "../state/useDataTable.js";
import { createLocalDataSource } from "../query/createLocalDataSource.js";
import type { DataTableView, ReactDataTableColumn, UrlStateAdapter, ViewStorage } from "../types.js";

interface Row {
  id: number;
  name: string;
  age: number;
}

const columns: ReactDataTableColumn<Row>[] = [
  { key: "id", title: "ID", type: "number" },
  { key: "name", title: "Name", type: "text", searchable: true, sortable: true, filterable: true },
  { key: "age", title: "Age", type: "number", sortable: true, filterable: true },
];
const rows: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}`, age: 20 + i }));
const filters: FilterGroup = { operator: "AND", filters: [{ field: "age", operator: "gte", value: 40 }] };

function recordingSource(): { source: DataSource<Row>; queries: DataTableQuery[] } {
  const local = createLocalDataSource(rows, columns);
  const queries: DataTableQuery[] = [];
  return {
    queries,
    source: {
      fetch: (query, options) => {
        queries.push(structuredClone(query));
        return local.fetch(query, options);
      },
    },
  };
}

function memoryStorage(initial: Record<string, DataTableView> = {}) {
  const records = new Map(Object.entries(initial));
  const storage: ViewStorage = {
    load: (tableId) => records.get(tableId) ?? null,
    save: (tableId, view) => void records.set(tableId, view),
    clear: (tableId) => void records.delete(tableId),
  };
  return { storage, records };
}

function urlAdapter(initial = ""): UrlStateAdapter {
  let params = new URLSearchParams(initial);
  return { get: () => new URLSearchParams(params), set: (next) => void (params = new URLSearchParams(next)) };
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("useDataTable — saved view", () => {
  it("saveView() stores columns, filters, sorting, page size and densities; the next mount opens with them in its FIRST query", async () => {
    const first = recordingSource();
    const { result, unmount } = renderHook(() => useDataTable({ dataSource: first.source, columns, rowKey: "id", tableId: "logs" }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setFilters(filters));
    act(() => result.current.setSorting([{ field: "age", direction: "desc" }]));
    act(() => result.current.pagination.onChange(1, 50));
    act(() => result.current.setDensity("large"));
    act(() => result.current.setColumnState(result.current.columnState.map((c) => (c.key === "age" ? { ...c, width: 222 } : c))));
    await act(() => result.current.saveView!({ extras: { rowNumber: true } }));
    unmount();

    const second = recordingSource();
    const { result: next } = renderHook(() => useDataTable({ dataSource: second.source, columns, rowKey: "id", tableId: "logs" }));
    await waitFor(() => expect(next.current.loading).toBe(false));

    expect(second.queries).toHaveLength(1);
    expect(second.queries[0]).toMatchObject({ filters, sorting: [{ field: "age", direction: "desc" }], pagination: { page: 1, pageSize: 50 } });
    expect(next.current.density).toBe("large");
    expect(next.current.columnState.find((c) => c.key === "age")?.width).toBe(222);
    expect(next.current.savedView?.extras).toEqual({ rowNumber: true });
  });

  it("changes are not persisted without saveView()", async () => {
    const { source } = recordingSource();
    const { result, unmount } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "logs" }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setFilters(filters));
    act(() => result.current.setDensity("small"));
    unmount();
    expect(window.localStorage.length).toBe(0);
  });

  it("resetView() returns everything to the option defaults and deletes the saved view", async () => {
    const { storage, records } = memoryStorage({
      logs: { schemaVersion: 1, filters, sorting: [{ field: "age", direction: "asc" }], pageSize: 50, density: "large", columns: [{ key: "name", order: 0, hidden: true }] },
    });
    const { source, queries } = recordingSource();
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "logs", viewStorage: storage, density: "small" }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.filters).toEqual(filters);

    await act(() => result.current.resetView!());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(records.has("logs")).toBe(false);
    expect(result.current.savedView).toBeNull();
    expect(result.current.filters).toBeNull();
    expect(result.current.sorting).toEqual([]);
    expect(result.current.pagination.pageSize).toBe(20);
    expect(result.current.density).toBe("small");
    expect(result.current.columnState.every((c) => !c.hidden)).toBe(true);
    expect(queries.at(-1)).toMatchObject({ pagination: { page: 1, pageSize: 20 }, sorting: [] });
  });

  it("an asynchronous storage holds the first query until the view arrives", async () => {
    let resolve!: (view: DataTableView) => void;
    const storage: ViewStorage = {
      load: () => new Promise<DataTableView>((r) => (resolve = r)),
      save: () => undefined,
      clear: () => undefined,
    };
    const { source, queries } = recordingSource();
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "logs", viewStorage: storage }));
    await new Promise((r) => setTimeout(r, 20));
    expect(queries).toHaveLength(0);

    await act(async () => resolve({ schemaVersion: 1, filters }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(queries).toHaveLength(1);
    expect(queries[0]!.filters).toEqual(filters);
  });

  it("a failing storage falls back to the defaults", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage: ViewStorage = { load: () => Promise.reject(new Error("offline")), save: () => undefined, clear: () => undefined };
    const { source, queries } = recordingSource();
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "logs", viewStorage: storage }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(queries).toHaveLength(1);
    expect(queries[0]!.filters).toBeNull();
  });

  it("a query in the URL wins over the query of the view; the view's columns still apply", async () => {
    const { storage } = memoryStorage({ logs: { schemaVersion: 1, filters, density: "large", columns: [{ key: "name", order: 0, hidden: true }] } });
    const { source, queries } = recordingSource();
    const { result } = renderHook(() =>
      useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "logs", viewStorage: storage, syncWithUrl: urlAdapter("sort=name:asc") }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(queries).toHaveLength(1);
    expect(queries[0]).toMatchObject({ sorting: [{ field: "name", direction: "asc" }] });
    expect(queries[0]!.filters).toBeNull();
    expect(result.current.density).toBe("large");
    expect(result.current.columnState.find((c) => c.key === "name")?.hidden).toBe(true);
  });

  it("an empty URL keeps the view's query and receives it", async () => {
    const { storage } = memoryStorage({ logs: { schemaVersion: 1, filters } });
    const url = urlAdapter();
    const { source, queries } = recordingSource();
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "logs", viewStorage: storage, syncWithUrl: url }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(queries).toHaveLength(1);
    expect(queries[0]!.filters).toEqual(filters);
    await waitFor(() => expect(url.get().has("f")).toBe(true));
  });

  it("a view of another schemaVersion and malformed fields are ignored", async () => {
    const { storage } = memoryStorage({
      old: { schemaVersion: 1, filters },
      bad: { schemaVersion: 2, filters: { nope: true } as unknown as FilterGroup, sorting: [{ field: "age", direction: "sideways" }] as never, pageSize: -3, density: "huge" as never },
    });
    const { source, queries } = recordingSource();
    const { result: a } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "old", schemaVersion: 2, viewStorage: storage }));
    await waitFor(() => expect(a.current.loading).toBe(false));
    expect(a.current.filters).toBeNull();
    expect(a.current.savedView).toBeNull();

    const { result: b } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "bad", schemaVersion: 2, viewStorage: storage }));
    await waitFor(() => expect(b.current.loading).toBe(false));
    expect(b.current.filters).toBeNull();
    expect(b.current.sorting).toEqual([]);
    expect(b.current.pagination.pageSize).toBe(20);
    expect(b.current.density).toBe("xsmall");
    expect(queries.every((q) => !q.filters)).toBe(true);
  });

  it("a column record of the earlier auto-saving version is read once as the saved view", async () => {
    window.localStorage.setItem("datatablex:columns:legacy", JSON.stringify({ schemaVersion: 1, columnState: [{ key: "age", order: 0, width: 140 }] }));
    const { source } = recordingSource();
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id", tableId: "legacy" }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.columnState[0]).toMatchObject({ key: "age", width: 140 });

    await act(() => result.current.resetView!());
    expect(window.localStorage.getItem("datatablex:columns:legacy")).toBeNull();
  });

  it("saveView() rejects without a tableId", async () => {
    const { source } = recordingSource();
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id" }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.saveView!()).rejects.toThrow(/tableId/);
  });
});
