import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Switch } from "antd";
import type { DataSource, DataTableEndpointMeta, DataTableQuery } from "@datatablex/core";
import { createLocalDataSource } from "@datatablex/react";
import type { ReactDataTableColumn } from "@datatablex/react";
import { DataTable, fitColumnWidths } from "../DataTable.js";

/** The settings menu, the header buttons, simple mode, the hidden "Add filter" button and `toolbarExtra`. */

interface Row {
  id: number;
  name: string;
  age: number;
}

const rows: Row[] = [
  { id: 1, name: "Alice", age: 30 },
  { id: 2, name: "Bob", age: 25 },
  { id: 3, name: "Carol", age: 40 },
];

const columns: ReactDataTableColumn<Row>[] = [
  { key: "id", title: "ID", type: "number" },
  { key: "name", title: "Name", type: "text", sortable: true, filterable: true },
  { key: "age", title: "Age", type: "number", sortable: true, filterable: true },
];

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

const lastSorting = (queries: DataTableQuery[]) => queries[queries.length - 1]!.sorting;
/** Whether a round header button shows its background (jsdom reads `transparent` back as `none`). */
const filled = (el: HTMLElement) => !["", "none", "transparent"].includes(el.style.background);

afterEach(() => window.localStorage.clear());

describe("<DataTable> — header buttons (standard mode)", () => {
  it("the round sort button sorts directly: ascending, descending, off", async () => {
    const { source, queries } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    const sortButton = screen.getByTestId("column-sort-age");
    expect(sortButton).toHaveAccessibleName("Sort by Age");

    await user.click(sortButton);
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "age", direction: "asc" }]));
    await user.click(sortButton);
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "age", direction: "desc" }]));
    await user.click(sortButton);
    await waitFor(() => expect(lastSorting(queries)).toEqual([]));
    // The menu did not open on the way.
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("the round background shows only while the pointer is on a button, and not after a click", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    const sortButton = screen.getByTestId("column-sort-age");
    expect(filled(sortButton)).toBe(false);

    await user.hover(sortButton);
    expect(filled(sortButton)).toBe(true);
    await user.click(sortButton);
    expect(filled(sortButton)).toBe(false);
    await user.unhover(sortButton);
    await user.hover(sortButton);
    expect(filled(sortButton)).toBe(true);

    await user.hover(screen.getByText("Name"));
    expect(filled(screen.getByTestId("column-header-trigger-name"))).toBe(false);
  });

  it("the round buttons carry the class and read their colors from CSS variables", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const sortButton = screen.getByTestId("column-sort-age");
    expect(sortButton).toHaveClass("dtx-header-button", "dtx-header-button--sort");
    expect(sortButton).not.toHaveClass("dtx-header-button--active");
    expect(sortButton.getAttribute("style")).toContain("var(--dtx-header-icon-color");
    expect(screen.getByTestId("column-header-trigger-name")).toHaveClass("dtx-header-button", "dtx-header-button--menu");

    await userEvent.setup().click(sortButton);
    await waitFor(() => expect(sortButton).toHaveClass("dtx-header-button--active"));
    expect(sortButton.getAttribute("style")).toContain("var(--dtx-header-icon-active-color");
  });

  it("a hidden button takes no room in the header; it shows on hover and on keyboard focus", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const sortButton = screen.getByTestId("column-sort-age");
    const menuButton = screen.getByTestId("column-header-trigger-age");
    for (const b of [sortButton, menuButton]) {
      expect(b.style.width).toBe("0px");
      expect(b.style.marginInlineEnd).toBe("0px");
    }
    expect(sortButton.style.marginInlineStart).toBe("0px");
    const user = userEvent.setup();
    await user.hover(screen.getByTestId("column-header-age"));
    await waitFor(() => expect(sortButton.style.width).toBe("22px"));
    expect(menuButton.style.width).toBe("22px");
    await user.unhover(screen.getByTestId("column-header-age"));
    await waitFor(() => expect(sortButton.style.width).toBe("0px"));
    sortButton.focus();
    await waitFor(() => expect(sortButton.style.width).toBe("22px"));
  });

  it("a sorted column keeps its arrow (and its room) without hover", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("column-sort-age"));
    await user.unhover(screen.getByTestId("column-header-age"));
    (document.activeElement as HTMLElement | null)?.blur();
    await waitFor(() => expect(screen.getByTestId("column-header-trigger-age").style.width).toBe("0px"));
    expect(screen.getByTestId("column-sort-age").style.width).toBe("22px");
  });

  it("the round three-dot button opens the header menu; a column that cannot be sorted has no sort button", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(screen.queryByTestId("column-sort-id")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId("column-header-trigger-name"));
    expect(await screen.findByRole("menu", { name: /Name/ })).toBeInTheDocument();
  });
});

describe("<DataTable> — multi-column sort (Shift+click)", () => {
  const sortColumns: ReactDataTableColumn<Row>[] = columns.map((c) => ({ ...c, sortable: true }));

  it("Shift+click adds columns in order, turns one descending in place, removes it; a plain click sorts by one column again", async () => {
    const { source, queries } = recordingSource();
    render(<DataTable dataSource={source} columns={sortColumns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    const shiftClick = async (el: HTMLElement) => {
      await user.keyboard("{Shift>}");
      await user.click(el);
      await user.keyboard("{/Shift}");
    };

    await user.click(screen.getByTestId("column-sort-age"));
    await shiftClick(screen.getByTestId("column-sort-name"));
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "age", direction: "asc" }, { field: "name", direction: "asc" }]));
    expect(screen.getByTestId("column-sort-index-age")).toHaveTextContent("1");
    expect(screen.getByTestId("column-sort-index-name")).toHaveTextContent("2");

    await shiftClick(screen.getByTestId("column-sort-age"));
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "age", direction: "desc" }, { field: "name", direction: "asc" }]));

    await shiftClick(screen.getByTestId("column-sort-age"));
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "name", direction: "asc" }]));
    // A single sorted column shows no number.
    expect(screen.queryByTestId("column-sort-index-name")).not.toBeInTheDocument();

    await shiftClick(screen.getByTestId("column-sort-id"));
    await user.click(screen.getByTestId("column-sort-id"));
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "id", direction: "desc" }]));
  });

  it("Shift+click beyond maxSortCount warns and keeps the sort", async () => {
    const { source, queries } = recordingSource();
    const withMeta: DataSource<Row> = {
      ...source,
      getMeta: () =>
        Promise.resolve<DataTableEndpointMeta>({
          version: 1,
          protocol: { version: 1, supported: [1] },
          primaryKey: "id",
          limits: { maxPageSize: 500, maxFilterDepth: 3, maxFilterCount: 50, maxInValues: 500, maxSearchLength: 200, maxSortCount: 1, maxOffset: null },
          fields: {
            id: { type: "number", filterOperators: ["eq"], sortable: true, searchable: false },
            name: { type: "text", filterOperators: ["eq"], sortable: true, searchable: true },
            age: { type: "number", filterOperators: ["eq"], sortable: true, searchable: false },
          },
        }),
    };
    render(<DataTable dataSource={withMeta} columns={sortColumns} rowKey="id" awaitMeta />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("column-sort-age"));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByTestId("column-sort-name"));
    await user.keyboard("{/Shift}");
    expect(await screen.findByText("You can sort by at most 1 columns.")).toBeInTheDocument();
    expect(lastSorting(queries)).toEqual([{ field: "age", direction: "asc" }]);
  });

  it("simple mode: Shift+click on a header adds it to the sort", async () => {
    const { source, queries } = recordingSource();
    render(<DataTable dataSource={source} columns={sortColumns} rowKey="id" headerMode="simple" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("column-header-sort-age"));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByTestId("column-header-sort-name"));
    await user.keyboard("{/Shift}");
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "age", direction: "asc" }, { field: "name", direction: "asc" }]));
  });
});

describe("<DataTable> — simple header mode", () => {
  it('headerMode="simple": clicking the header cycles the sort, there is no menu and no filter bar', async () => {
    const { source, queries } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" headerMode="simple" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    expect(screen.queryByTestId("column-header-trigger-name")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Filters" })).not.toBeInTheDocument();

    const header = screen.getByTestId("column-header-sort-name");
    await user.click(header);
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "name", direction: "asc" }]));
    await user.click(header);
    await waitFor(() => expect(lastSorting(queries)).toEqual([{ field: "name", direction: "desc" }]));
    await user.click(header);
    await waitFor(() => expect(lastSorting(queries)).toEqual([]));
  });
});

describe("<DataTable> — the \"Add filter\" button", () => {
  it("is hidden by default; the header shortcut still opens the rule editor", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const bar = screen.getByRole("group", { name: "Filters" });
    expect(within(bar).queryByRole("button", { name: /Add filter/ })).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByTestId("column-header-trigger-name"));
    await user.click(await screen.findByRole("menuitem", { name: /Filter/ }));
    expect(await screen.findByRole("button", { name: "Apply" })).toBeInTheDocument();
  });

  it("filterBar={{ addButton: true }} shows it", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" filterBar={{ addButton: true }} />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(within(screen.getByRole("group", { name: "Filters" })).getByRole("button", { name: /Add filter/ })).toBeInTheDocument();
  });
});

describe("<DataTable> — settings menu", () => {
  it("the row height choice sets the body and header density", async () => {
    const { source } = recordingSource();
    const { container } = render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("settings-button"));
    await user.click(await screen.findByText("Wide"));
    await waitFor(() => expect(container.querySelector<HTMLElement>("tbody td")!.style.padding).toBe("6px 4px"));
    await user.click(screen.getByText("Narrow"));
    await waitFor(() => expect(container.querySelector<HTMLElement>("tbody td")!.style.padding).toBe("2px"));
    expect(screen.getByTestId("column-header-name").style.padding).toBe("2px");
  });

  it("Save stores filters, sorting and density; the next mount opens with them; Reset returns to the defaults", async () => {
    function Table() {
      const [source] = useState(() => recordingSource());
      return <DataTable dataSource={source.source} columns={columns} rowKey="id" tableId="people" />;
    }
    const first = render(<Table />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("column-sort-age"));
    await user.click(screen.getByTestId("settings-button"));
    await user.click(await screen.findByText("Narrow"));
    await user.click(screen.getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(window.localStorage.getItem("datatablex:view:people")).not.toBeNull());
    expect(JSON.parse(window.localStorage.getItem("datatablex:view:people")!)).toMatchObject({ sorting: [{ field: "age", direction: "asc" }], density: "mini", headerDensity: "mini" });
    first.unmount();

    const second = render(<Table />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(screen.getByTestId("column-sort-age").closest("th")).toHaveAttribute("aria-sort", "ascending");
    expect(second.container.querySelector<HTMLElement>("tbody td")!.style.padding).toBe("2px");

    await user.click(screen.getByTestId("settings-button"));
    await user.click(await screen.findByRole("button", { name: /Reset to defaults/ }));
    await waitFor(() => expect(window.localStorage.getItem("datatablex:view:people")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("column-sort-age").closest("th")).not.toHaveAttribute("aria-sort"));
  });

  it("header titles stay on one line with the full text as a tooltip; the switch wraps them and Save keeps it; Reset turns it off", async () => {
    function Table() {
      const [source] = useState(() => recordingSource());
      return <DataTable dataSource={source.source} columns={columns} rowKey="id" tableId="people" />;
    }
    const title = () => screen.getByTestId("column-header-name").querySelector<HTMLElement>("span[title], span")!;
    const first = render(<Table />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(title().style.whiteSpace).toBe("nowrap");
    expect(title().style.textOverflow).toBe("ellipsis");
    expect(title()).toHaveAttribute("title", "Name");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("settings-button"));
    await user.click(await screen.findByTestId("settings-header-wrap"));
    await waitFor(() => expect(title().style.whiteSpace).toBe(""));
    expect(title()).not.toHaveAttribute("title");
    await user.click(screen.getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(window.localStorage.getItem("datatablex:view:people")).not.toBeNull());
    expect(JSON.parse(window.localStorage.getItem("datatablex:view:people")!).extras).toMatchObject({ headerWrap: true });
    first.unmount();

    render(<Table />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(title().style.whiteSpace).toBe("");
    await user.click(screen.getByTestId("settings-button"));
    await user.click(await screen.findByRole("button", { name: /Reset to defaults/ }));
    await waitFor(() => expect(title().style.whiteSpace).toBe("nowrap"));
  });

  it("settings.headerWrap={false} hides the switch", async () => {
    const { source } = recordingSource();
    render(<DataTable dataSource={source} columns={columns} rowKey="id" settings={{ headerWrap: false }} />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    await userEvent.setup().click(screen.getByTestId("settings-button"));
    await screen.findByText("Fit to width");
    expect(screen.queryByTestId("settings-header-wrap")).not.toBeInTheDocument();
  });

  it("settings.density offers the app's own densities and labels", async () => {
    const { source } = recordingSource();
    const { container } = render(
      <DataTable
        dataSource={source}
        columns={columns}
        rowKey="id"
        settings={{ density: [{ value: "middle", label: "Normal" }, { value: "large", label: "Roomy" }] }}
      />,
    );
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("settings-button"));
    expect(screen.queryByText("Narrow")).not.toBeInTheDocument();
    await user.click(await screen.findByText("Normal"));
    await waitFor(() => expect(container.querySelector(".ant-table-medium")).not.toBeNull());
  });

  it("without a tableId there is no Save; settings={false} hides the button", async () => {
    const { source } = recordingSource();
    const { unmount } = render(<DataTable dataSource={source} columns={columns} rowKey="id" />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    await userEvent.setup().click(screen.getByTestId("settings-button"));
    await screen.findByText("Fit to width");
    expect(screen.queryByRole("button", { name: /Save/ })).not.toBeInTheDocument();
    unmount();

    render(<DataTable dataSource={source} columns={columns} rowKey="id" settings={false} />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(screen.queryByTestId("settings-button")).not.toBeInTheDocument();
  });
});

describe("fitColumnWidths", () => {
  it("scales the columns to the available width, keeps the minimum, and sums exactly", () => {
    const widths = fitColumnWidths(
      [
        { key: "a", width: 300 },
        { key: "b", width: 500 },
        { key: "c", width: 200 },
      ],
      701,
    );
    expect([...widths.values()].reduce((s, w) => s + w, 0)).toBe(701);
    expect(widths.get("a")).toBe(210);
    expect(widths.get("b")).toBe(350);

    const tiny = fitColumnWidths([{ key: "a", width: 100 }, { key: "b", width: 1000 }], 400);
    expect(tiny.get("a")).toBe(40);
  });
});

describe("<DataTable> — toolbarExtra", () => {
  it("renders any content in the toolbar; the function form receives the table", async () => {
    const { source } = recordingSource();
    render(
      <DataTable
        dataSource={source}
        columns={columns}
        rowKey="id"
        toolbarExtra={(table) => <Switch aria-label="Show archived" data-total={table.pagination.total} />}
      />,
    );
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("switch", { name: "Show archived" })).toHaveAttribute("data-total", "3"));
  });
});
