import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, HTMLAttributes, KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { Button, Divider, Popover, Space, Typography, theme } from "antd";
import type { Density, ReactDataTableColumn } from "@datatablex/react";
import { cellPadding } from "./density.js";
import { ChevronRightIcon, CloseIcon, FilterIcon, HeaderMoreIcon, HeaderSortAscIcon, HeaderSortDescIcon, SortAscIcon, SortDescIcon, SortIcon, WrapIcon } from "./icons.js";
import { enUS, useDataTableLocale } from "./locale.js";
import type { DataTableLocale } from "./locale.js";
import { columnLabel } from "./ruleEditor.js";

/** Sort direction of a column in the header menu: `undefined` means the column is not sorted. */
export type SortDirection = "ascend" | "descend" | undefined;

/**
 * How the column headers behave (see `DataTableProps.headerMode`).
 * `"standard"`: on hover a round sort button appears right after the title and
 * a round menu button at the right end. `"simple"`: the whole header sorts, there is no menu.
 */
export type HeaderMode = "standard" | "simple";

/** The direction after `current` in the header sort cycle: ascending, descending, off. */
export function nextSortDirection(current: SortDirection): SortDirection {
  return current === undefined ? "ascend" : current === "ascend" ? "descend" : undefined;
}

/** Props of {@link ColumnHeaderMenu}. */
export interface ColumnHeaderMenuProps<T> {
  /** The column this menu belongs to; its `type` decides the sort labels and its label names the menu for assistive technology. */
  column: ReactDataTableColumn<T>;
  /** Header content rendered inside the trigger button. */
  title: ReactNode;
  /** Whether the "Sort" row is offered in the menu. */
  sortable: boolean;
  /** Current sort direction of the column; shown as an arrow on the trigger and as the checked option in the sort panel. */
  sortDirection: SortDirection;
  /** Whether the cell content wraps onto multiple lines. It applies to every column, independent of sorting and filtering. */
  wrap: boolean;
  /**
   * Whether the header title wraps onto several lines. When `false` the title
   * stays on one line, is cut with an ellipsis, and shows the full text as a
   * tooltip.
   *
   * @default false
   */
  titleWrap?: boolean;
  /** Density of the table. The padding is taken from the `<th>` (see `cellPadding` in `density.ts`) and re-applied here so the trigger looks consistent at every size. */
  density: Density;
  /**
   * `"standard"` shows the sort and menu buttons; `"simple"` turns the whole
   * header into a sort button and offers no menu.
   *
   * @default "standard"
   */
  mode?: HeaderMode;
  /** Called with the chosen direction, or `undefined` when the sort is removed. */
  onSortChange: (direction: SortDirection) => void;
  /** Called when the user toggles content wrapping for the column. */
  onWrapToggle: () => void;
  /**
   * Called by the header sort button (and the whole header in simple mode).
   * `additive` is `true` for a Shift+click, which adds the column to the
   * current sorting instead of replacing it. Without it the button calls
   * `onSortChange` with the next direction.
   */
  onSortToggle?: (additive: boolean) => void;
  /** The 1-based position of the column in a multi-column sort; shown next to the arrow. */
  sortIndex?: number;
  /**
   * When provided, the menu shows a "Filter" row: it closes the menu and opens
   * the rule editor for this column's field in the filter bar. The filter bar
   * is the only filter interface; the header menu has no filter box of its own.
   */
  onFilterShortcut?: () => void;
}

type SubmenuView = "sort";
type MenuView = "menu" | SubmenuView;

const ROW_STYLE: CSSProperties = { justifyContent: "flex-start", display: "flex", alignItems: "center" };

const MENU_ITEM_SELECTOR = "[role^='menuitem']:not([disabled])";

/**
 * Labels of the sort directions by column TYPE. "A → Z" only makes sense for
 * text; on number and date columns it would give the user a wrong mental model.
 */
export function sortLabelsFor<T>(column: ReactDataTableColumn<T>, locale: DataTableLocale = enUS): { asc: string; desc: string } {
  switch (column.type) {
    case "number":
    case "currency":
      return { asc: locale.sortNumberAsc, desc: locale.sortNumberDesc };
    case "date":
    case "datetime":
    case "time":
      return { asc: locale.sortDateAsc, desc: locale.sortDateDesc };
    default:
      return { asc: locale.sortTextAsc, desc: locale.sortTextDesc };
  }
}

/** A row of the main menu: icon plus text; a row that opens a submenu also shows a direction arrow on the right. */
function MenuRow({
  icon,
  label,
  submenu,
  expanded,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  /** The submenu this row opens. It can also be opened with the right arrow key, and focus returns to this row when the submenu closes. */
  submenu?: SubmenuView;
  expanded?: boolean;
  onClick: () => void;
}) {
  const { token } = theme.useToken();
  return (
    <Button
      type="text"
      block
      role="menuitem"
      icon={icon}
      aria-haspopup={submenu ? "true" : undefined}
      aria-expanded={submenu ? Boolean(expanded) : undefined}
      data-submenu={submenu}
      style={{ ...ROW_STYLE, background: expanded ? token.controlItemBgActive : undefined }}
      onClick={onClick}
    >
      <span style={{ flex: 1, textAlign: "start" }}>{label}</span>
      {submenu ? <ChevronRightIcon /> : null}
    </Button>
  );
}

/** Title of the submenu on the right. It is not interactive; going back is done with the left arrow, Escape or the row in the main menu. */
function SubmenuTitle({ label }: { label: string }) {
  return (
    <Typography.Text strong style={{ display: "block", padding: "5px 15px" }}>
      {label}
    </Typography.Text>
  );
}

/**
 * Moves focus to the next or previous menu item inside `container`, wrapping
 * around at the ends. It is only called while a menu item has focus: in inputs
 * the arrow keys control the caret and the number step.
 */
function moveFocus(container: HTMLElement, from: HTMLElement, step: 1 | -1) {
  const items = Array.from(container.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR));
  if (!items.length) return;
  const index = items.indexOf(from);
  items[(index + step + items.length) % items.length]?.focus();
}

/**
 * Column header menu: the main menu lists, with icons, "Filter" and "Sort"
 * (when applicable) and the wrap/unwrap content row, which applies to EVERY
 * column. "Sort" opens a submenu to the right of the main menu WITHOUT closing
 * it; "Filter" opens the rule editor for that field in the filter bar; the wrap
 * row is an immediate action. The submenu opens on click and stays open until
 * another row is chosen, or until the left arrow or Escape is pressed, so it
 * does not close while the pointer moves between the two panels.
 *
 * Keyboard: up/down moves within a panel, right opens the submenu, left and
 * Escape return from the submenu to the row that opened it; in the main menu
 * Escape closes the menu.
 */
export function ColumnHeaderMenu<T>({
  column,
  title,
  sortable,
  sortDirection,
  wrap,
  titleWrap = false,
  density,
  mode = "standard",
  onSortChange,
  onSortToggle,
  sortIndex,
  onWrapToggle,
  onFilterShortcut,
}: ColumnHeaderMenuProps<T>) {
  const { token } = theme.useToken();
  const locale = useDataTableLocale();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // Simple mode: the badge of the whole-header button is highlighted on hover,
  // and not again after a click until the pointer leaves the header.
  const [headerPressed, setHeaderPressed] = useState(false);
  const [view, setView] = useState<MenuView>("menu");
  const handleOpenChange = useCallback(
    (next: boolean) => {
      // The popover always reopens on the main menu, so a previous submenu does not leak into it.
      if (next) setView("menu");
      setOpen(next);
    },
    [],
  );

  const applySort = useCallback(
    (direction: SortDirection) => {
      onSortChange(direction);
      setOpen(false);
    },
    [onSortChange],
  );

  const toggleWrap = useCallback(() => {
    onWrapToggle();
    setOpen(false);
  }, [onWrapToggle]);

  /** Clicking the row of the open submenu again closes the submenu. */
  const toggleSubmenu = (next: SubmenuView) => setView((current) => (current === next ? "menu" : next));

  // When a submenu opens, focus moves to its first item; when it closes, focus
  // returns to the row that opened it. Otherwise, once the clicked item leaves
  // the DOM, focus falls to `<body>` and neither arrow/Tab navigation nor
  // Escape reaches the panel.
  const panelRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const lastSubmenuRef = useRef<SubmenuView | null>(null);
  useEffect(() => {
    if (!open) {
      lastSubmenuRef.current = null;
      return;
    }
    const id = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      let target: HTMLElement | null = null;
      if (view !== "menu") {
        lastSubmenuRef.current = view;
        const submenu = submenuRef.current;
        target = submenu?.querySelector<HTMLElement>(`${MENU_ITEM_SELECTOR}, button`) ?? null;
      } else if (lastSubmenuRef.current) {
        target = panel.querySelector<HTMLElement>(`[data-submenu='${lastSubmenuRef.current}']`);
        lastSubmenuRef.current = null;
      }
      (target ?? panel.querySelector<HTMLElement>(MENU_ITEM_SELECTOR))?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [open, view]);

  // Escape closes the submenu first, then the menu itself. The arrow keys are
  // only handled while a menu item has focus.
  const handleKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation();
    const target = e.target as HTMLElement;
    if (e.key === "Escape") {
      e.preventDefault();
      if (view !== "menu") setView("menu");
      else setOpen(false);
      return;
    }
    if (!target.matches(MENU_ITEM_SELECTOR)) return;
    const inSubmenu = Boolean(submenuRef.current?.contains(target));
    const container = target.closest<HTMLElement>("[role='menu']");
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && container) {
      e.preventDefault();
      moveFocus(container, target, e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "ArrowRight" && !inSubmenu && target.dataset.submenu) {
      e.preventDefault();
      setView(target.dataset.submenu as SubmenuView);
    } else if (e.key === "ArrowLeft" && inSubmenu) {
      e.preventDefault();
      setView("menu");
    }
  };

  const sortLabels = sortLabelsFor(column, locale);

  const sortPanel = (
    <>
      <SubmenuTitle label={locale.sort} />
      <Divider style={{ margin: "4px 0" }} />
      <Space orientation="vertical" style={{ width: "100%" }} size={0}>
        <Button
          type="text"
          block
          role="menuitemradio"
          icon={<SortAscIcon />}
          aria-checked={sortDirection === "ascend"}
          style={ROW_STYLE}
          onClick={() => applySort("ascend")}
        >
          {sortDirection === "ascend" ? "✓ " : ""}
          {locale.sortOption(sortLabels.asc)}
        </Button>
        <Button
          type="text"
          block
          role="menuitemradio"
          icon={<SortDescIcon />}
          aria-checked={sortDirection === "descend"}
          style={ROW_STYLE}
          onClick={() => applySort("descend")}
        >
          {sortDirection === "descend" ? "✓ " : ""}
          {locale.sortOption(sortLabels.desc)}
        </Button>
        {sortDirection ? (
          <Button type="text" block role="menuitem" icon={<CloseIcon />} style={ROW_STYLE} onClick={() => applySort(undefined)}>
            {locale.removeSort}
          </Button>
        ) : null}
      </Space>
    </>
  );

  const menuPanel = (
    <Space orientation="vertical" style={{ width: "100%" }} size={0}>
      {onFilterShortcut ? (
        <MenuRow
          icon={<FilterIcon />}
          label={locale.filter}
          onClick={() => {
            setOpen(false);
            onFilterShortcut();
          }}
        />
      ) : null}
      {sortable ? (
        <MenuRow icon={<SortIcon />} label={locale.sort} submenu="sort" expanded={view === "sort"} onClick={() => toggleSubmenu("sort")} />
      ) : null}
      <MenuRow icon={<WrapIcon />} label={wrap ? locale.unwrapContent : locale.wrapContent} onClick={toggleWrap} />
    </Space>
  );

  const label = columnLabel(column);
  // The buttons are always in the DOM (so they stay in the tab order) and are
  // only faded out: they show on hover, on keyboard focus and while the menu is
  // open; the sort button stays visible while the column is sorted, as the
  // indicator of the direction.
  const active = hovered || focused || open;
  const cycleSort = (e: { shiftKey: boolean }) => {
    if (onSortToggle) onSortToggle(e.shiftKey);
    else onSortChange(nextSortDirection(sortDirection));
  };
  // A Shift+click would otherwise select the header text up to the last click.
  const preventShiftSelection = (e: { shiftKey: boolean; preventDefault: () => void }) => {
    if (e.shiftKey) e.preventDefault();
  };
  const sortButton = sortable ? (
    <RoundButton
      testId={`column-sort-${column.key}`}
      kind="sort"
      ariaLabel={locale.sortColumn(label)}
      visible={active || sortDirection !== undefined}
      emphasized={sortDirection !== undefined}
      // In simple mode the whole header is the button; a nested button would be invalid HTML.
      decorative={mode === "simple"}
      highlighted={mode === "simple" ? hovered && !headerPressed : undefined}
      onClick={mode === "simple" ? undefined : cycleSort}
      onMouseDown={mode === "simple" ? undefined : preventShiftSelection}
    >
      {sortDirection === "descend" ? <HeaderSortDescIcon /> : <HeaderSortAscIcon />}
    </RoundButton>
  ) : null;
  const sortIndexNode =
    sortIndex !== undefined && sortDirection !== undefined ? (
      <span
        data-testid={`column-sort-index-${column.key}`}
        aria-hidden="true"
        className={`${HEADER_BUTTON_CLASS}-index`}
        style={{ flex: "none", fontSize: 11, lineHeight: 1, color: `var(--dtx-header-icon-active-color, ${token.colorPrimary})` }}
      >
        {sortIndex}
      </span>
    ) : null;
  // The title starts at the same left edge as the cell content; the sort arrow
  // follows the text, and the menu button is pushed to the right end. On one
  // line (the default) the title is cut with an ellipsis and the full text is
  // the tooltip; the buttons take room from it only while they show.
  const titleNode = (
    <span
      title={titleWrap ? undefined : label}
      style={{
        flex: "0 1 auto",
        minWidth: 0,
        overflow: "hidden",
        textAlign: "start",
        ...(titleWrap ? {} : { whiteSpace: "nowrap", textOverflow: "ellipsis" }),
      }}
    >
      {title}
    </span>
  );
  const containerStyle: CSSProperties = {
    // Same background tone as the row hover (`token.controlItemBgHover`). The
    // area covers the whole cell: the `<th>`'s own padding is reduced to 0
    // through `onHeaderCell` (see `DataTable.tsx`) and moved here with
    // `cellPadding`, so `width`/`height: 100%` also covers the padding.
    background: active ? token.controlItemBgHover : "transparent",
    border: "none",
    width: "100%",
    height: "100%",
    boxSizing: "border-box",
    padding: cellPadding(token, density),
    // The `<th>` cell is `overflow: visible` for the resize handle (see
    // `ResizableTitle`), so header text that overflows in `ellipsis` columns is
    // clipped here.
    overflow: "hidden",
    font: "inherit",
    color: "inherit",
    display: "flex",
    alignItems: "center",
    // No gap: a hidden button takes no room, so the spacing is the margin of a
    // button that shows (see `RoundButton`).
    transition: "background-color 0.15s",
  };
  const hoverHandlers = {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => {
      setHovered(false);
      setHeaderPressed(false);
    },
    onFocus: () => setFocused(true),
    onBlur: (e: { currentTarget: Element; relatedTarget: Element | null }) => {
      if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget)) setFocused(false);
    },
  };

  if (mode === "simple") {
    if (!sortable) {
      return (
        <div data-testid={`column-header-${column.key}`} style={containerStyle}>
          {titleNode}
        </div>
      );
    }
    return (
      <button type="button" data-testid={`column-header-sort-${column.key}`} aria-label={locale.sortColumn(label)} onClick={(e) => {
          cycleSort(e);
          setHeaderPressed(true);
        }}
        onMouseDown={preventShiftSelection}
        {...hoverHandlers} style={{ ...containerStyle, cursor: "pointer" }}>
        {titleNode}
        {sortButton}
        {sortIndexNode}
      </button>
    );
  }

  return (
    <div data-testid={`column-header-${column.key}`} {...hoverHandlers} style={containerStyle}>
      {titleNode}
      {sortButton}
      {sortIndexNode}
      <Popover
        trigger="click"
        open={open}
        onOpenChange={handleOpenChange}
        placement="bottomRight"
        content={
          <div
            ref={panelRef}
            style={{ display: "flex", alignItems: "stretch" }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
          >
            <div role="menu" aria-label={locale.columnMenu(label)} style={{ minWidth: 200 }}>
              {menuPanel}
            </div>
            {view !== "menu" ? (
              <div
                ref={submenuRef}
                role="menu"
                aria-label={locale.sort}
                style={{ minWidth: 220, marginInlineStart: 4, paddingInlineStart: 4, borderInlineStart: `1px solid ${token.colorSplit}` }}
              >
                {sortPanel}
              </div>
            ) : null}
          </div>
        }
      >
        <RoundButton
          testId={`column-header-trigger-${column.key}`}
          kind="menu"
          ariaLabel={locale.columnMenu(label)}
          visible={active}
          haspopup
          expanded={open}
          // Pushed to the right end; keeps clear of the resize handle at the right edge of the cell.
          style={{ marginInlineStart: "auto", marginInlineEnd: 4 }}
        >
          <HeaderMoreIcon />
        </RoundButton>
      </Popover>
    </div>
  );
}

/**
 * The class of the round header buttons, with the modifiers `--sort`, `--menu`,
 * `--active` (the column is sorted) and `--hover` (the background shows). Their
 * colors come from CSS variables, with the theme tokens as fallback:
 *
 * - `--dtx-header-icon-color`: the icon (`colorTextSecondary`)
 * - `--dtx-header-icon-active-color`: the arrow of a sorted column (`colorPrimary`)
 * - `--dtx-header-button-hover-bg`: the round background on hover (`colorFillSecondary`)
 */
export const HEADER_BUTTON_CLASS = "dtx-header-button";

interface RoundButtonProps extends Omit<HTMLAttributes<HTMLElement>, "style" | "children"> {
  testId: string;
  /** Which header button this is; it gives the `dtx-header-button--sort` or `--menu` class. */
  kind: "sort" | "menu";
  ariaLabel: string;
  visible: boolean;
  emphasized?: boolean;
  /** Rendered as a plain `<span>` without a role, when the button would sit inside another button. */
  decorative?: boolean;
  /** For a decorative badge: whether its round background shows (its parent button tracks the pointer). */
  highlighted?: boolean;
  haspopup?: boolean;
  expanded?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * The round header button: an icon with a round `colorFillSecondary`
 * background while the pointer is on it (not after a click). A hidden button
 * takes no room (zero width, no margin), so a narrow column keeps its whole
 * width for the title; it stays in the DOM and reachable with the keyboard,
 * and shows as soon as it gets focus. It forwards its ref and the remaining
 * props, because a `Popover` trigger injects both.
 */
const RoundButton = forwardRef<HTMLButtonElement, RoundButtonProps>(function RoundButton(
  { testId, kind, ariaLabel, visible, emphasized, decorative, highlighted, haspopup, expanded, style, children, ...rest },
  ref,
) {
  const { token } = theme.useToken();
  // The round background shows only while the pointer is on the button itself,
  // so it reads as a button; after a click it goes away until the pointer leaves.
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const showBackground = decorative ? Boolean(highlighted) : hovered && !pressed;
  const className = [HEADER_BUTTON_CLASS, `${HEADER_BUTTON_CLASS}--${kind}`, emphasized ? `${HEADER_BUTTON_CLASS}--active` : null, showBackground ? `${HEADER_BUTTON_CLASS}--hover` : null]
    .filter(Boolean)
    .join(" ");
  const shared: CSSProperties = {
    flex: "none",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 22,
    height: 22,
    padding: 0,
    border: "none",
    borderRadius: "50%",
    // The colors read CSS variables first, so an app can restyle only these
    // buttons (see `HEADER_BUTTON_CLASS`); the theme tokens are the fallback.
    background: showBackground ? `var(--dtx-header-button-hover-bg, ${token.colorFillSecondary})` : "transparent",
    color: emphasized ? `var(--dtx-header-icon-active-color, ${token.colorPrimary})` : `var(--dtx-header-icon-color, ${token.colorTextSecondary})`,
    fontSize: 16,
    opacity: visible ? 1 : 0,
    transition: "opacity 0.15s, background-color 0.15s",
    marginInlineStart: 4,
    ...style,
    // Hidden: no room in the row. An `auto` start margin (the menu button) stays, it only pushes.
    ...(visible ? {} : { width: 0, overflow: "hidden", marginInlineStart: style?.marginInlineStart === "auto" ? "auto" : 0, marginInlineEnd: 0 }),
  };
  if (decorative) {
    return (
      <span aria-hidden="true" data-testid={testId} className={className} style={shared}>
        {children}
      </span>
    );
  }
  return (
    <button
      {...rest}
      ref={ref}
      type="button"
      data-testid={testId}
      className={rest.className ? `${className} ${rest.className}` : className}
      aria-label={ariaLabel}
      aria-haspopup={haspopup ? "menu" : undefined}
      aria-expanded={haspopup ? Boolean(expanded) : undefined}
      // The handlers a `Popover` trigger injects through `rest` keep running.
      onMouseEnter={(e) => {
        setHovered(true);
        rest.onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        setHovered(false);
        setPressed(false);
        rest.onMouseLeave?.(e);
      }}
      onClick={(e) => {
        setPressed(true);
        rest.onClick?.(e);
      }}
      style={{ ...shared, cursor: "pointer" }}
    >
      {children}
    </button>
  );
});
