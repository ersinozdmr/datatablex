import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { DataSource, DataTableQuery, DataTableResult } from "@datatablex/core";
import { useDataTable } from "../state/useDataTable.js";
import type { ReactDataTableColumn } from "../types.js";

interface Row {
  id: number;
  name: string;
}

const columns: ReactDataTableColumn<Row>[] = [
  { key: "id", title: "ID", type: "number" },
  { key: "name", title: "Name", type: "text", sortable: true },
];

function page(rows: Row[], total = rows.length): DataTableResult<Row> {
  return { data: rows, pagination: { page: 1, pageSize: 20, total } };
}

/** A source whose `fetch` resolves only when the test says so. */
function controlledSource(cached: DataTableResult<Row> | undefined) {
  const resolvers: ((result: DataTableResult<Row>) => void)[] = [];
  const fetch = vi.fn(
    (_query: DataTableQuery) => new Promise<DataTableResult<Row>>((resolve) => resolvers.push(resolve)),
  );
  const peek = vi.fn((_query: DataTableQuery) => cached);
  const source: DataSource<Row> = { fetch, peek };
  return { source, fetch, peek, resolveNext: (result: DataTableResult<Row>) => resolvers.shift()?.(result) };
}

describe("DataSource.peek", () => {
  it("shows the cached rows in the first commit, before fetch resolves", () => {
    const { source, fetch, peek } = controlledSource(page([{ id: 1, name: "cached" }], 7));
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id" }));

    expect(result.current.data).toEqual([{ id: 1, name: "cached" }]);
    expect(result.current.pagination.total).toBe(7);
    expect(result.current.loading).toBe(false);
    expect(peek).toHaveBeenCalledWith(expect.objectContaining({ pagination: { page: 1, pageSize: 20 } }));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("replaces the cached rows with the fetch result without turning loading on", async () => {
    const { source, resolveNext } = controlledSource(page([{ id: 1, name: "cached" }]));
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id" }));
    expect(result.current.loading).toBe(false);

    act(() => resolveNext(page([{ id: 1, name: "fresh" }])));
    await waitFor(() => expect(result.current.data).toEqual([{ id: 1, name: "fresh" }]));
    expect(result.current.loading).toBe(false);
  });

  it("starts empty and loading when peek has nothing", async () => {
    const { source, resolveNext } = controlledSource(undefined);
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id" }));

    expect(result.current.data).toEqual([]);
    expect(result.current.loading).toBe(true);
    act(() => resolveNext(page([{ id: 2, name: "fetched" }])));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual([{ id: 2, name: "fetched" }]);
  });

  it("does not consult peek for reload(), which waits for fetch", async () => {
    const { source, peek, fetch, resolveNext } = controlledSource(page([{ id: 1, name: "cached" }]));
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id" }));
    act(() => resolveNext(page([{ id: 1, name: "fresh" }])));
    await waitFor(() => expect(result.current.data[0]?.name).toBe("fresh"));
    const peeks = peek.mock.calls.length;

    let reloaded: Promise<void> = Promise.resolve();
    act(() => {
      reloaded = result.current.reload();
    });
    expect(peek).toHaveBeenCalledTimes(peeks);
    expect(result.current.loading).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    await act(async () => {
      resolveNext(page([{ id: 1, name: "reloaded" }]));
      await reloaded;
    });
    expect(result.current.data).toEqual([{ id: 1, name: "reloaded" }]);
    expect(result.current.loading).toBe(false);
  });

  it("consults peek again when the query changes", async () => {
    const { source, peek } = controlledSource(page([{ id: 1, name: "cached" }]));
    const { result } = renderHook(() => useDataTable({ dataSource: source, columns, rowKey: "id" }));

    act(() => result.current.setSorting([{ field: "name", direction: "desc" }]));
    expect(peek).toHaveBeenLastCalledWith(expect.objectContaining({ sorting: [{ field: "name", direction: "desc" }] }));
    expect(result.current.loading).toBe(false);
  });
});
