import { useState } from "react";
import type { ReactNode } from "react";
import { Button, Divider, Popover, Segmented, Space, Switch, Typography } from "antd";
import type { Density } from "@datatablex/react";
import { FitWidthIcon, ResetIcon, SaveIcon, SettingsIcon } from "./icons.js";
import { useDataTableLocale } from "./locale.js";

/** A row height the settings menu offers: the density it sets and the text of its option. */
export interface DensityChoice {
  value: Density;
  label: ReactNode;
}

/** Props of {@link SettingsMenu}; an item whose handler is missing is not shown. */
export interface SettingsMenuProps {
  /** The current body density; a density outside `densityChoices` selects none. */
  density: Density;
  /** The options of the row height choice, in order. */
  densityChoices: readonly DensityChoice[];
  onDensityChange?: (density: Density) => void;
  onFitToWidth?: () => void;
  /** Whether the header titles wrap onto several lines. */
  headerWrap?: boolean;
  onHeaderWrapChange?: (wrap: boolean) => void;
  onSave?: () => Promise<void>;
  onReset?: () => Promise<void>;
}

/**
 * The settings button of the toolbar and its panel: row height, fit to width,
 * header wrapping, and the save / reset pair of the saved view.
 */
export function SettingsMenu({
  density,
  densityChoices,
  onDensityChange,
  onFitToWidth,
  headerWrap = false,
  onHeaderWrapChange,
  onSave,
  onReset,
}: SettingsMenuProps) {
  const locale = useDataTableLocale();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"save" | "reset" | null>(null);
  const run = (kind: "save" | "reset", action: () => Promise<void>) => {
    setBusy(kind);
    void action().finally(() => {
      setBusy(null);
      setOpen(false);
    });
  };
  const hasViewActions = Boolean(onSave || onReset);

  const panel = (
    <Space orientation="vertical" size={8} style={{ minWidth: 240 }} data-testid="settings-panel">
      {onDensityChange && densityChoices.length ? (
        <div>
          <Typography.Text type="secondary" style={{ display: "block", marginBottom: 4, fontSize: 12 }}>
            {locale.density}
          </Typography.Text>
          <Segmented
            block
            size="small"
            aria-label={locale.density}
            // Always controlled: with `undefined` the Segmented would fall back to its own
            // state and count the first option as selected, so its first click would do
            // nothing. A density outside the choices selects none.
            value={density}
            options={densityChoices.map((choice) => ({ value: choice.value, label: choice.label }))}
            onChange={(value) => onDensityChange(value as Density)}
          />
        </div>
      ) : null}
      {onFitToWidth ? (
        <Button
          size="small"
          block
          icon={<FitWidthIcon />}
          onClick={() => {
            onFitToWidth();
            setOpen(false);
          }}
        >
          {locale.fitToWidth}
        </Button>
      ) : null}
      {onHeaderWrapChange ? (
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, cursor: "pointer" }}>
          <Typography.Text style={{ fontSize: 12 }}>{locale.wrapHeaders}</Typography.Text>
          <Switch size="small" checked={headerWrap} onChange={onHeaderWrapChange} data-testid="settings-header-wrap" />
        </label>
      ) : null}
      {hasViewActions && (onDensityChange || onFitToWidth || onHeaderWrapChange) ? <Divider style={{ margin: "4px 0" }} /> : null}
      {hasViewActions ? (
        <div style={{ display: "flex", gap: 8 }}>
          {onSave ? (
            <Button size="small" type="primary" icon={<SaveIcon />} loading={busy === "save"} disabled={busy !== null} style={{ flex: 1 }} onClick={() => run("save", onSave)}>
              {locale.saveView}
            </Button>
          ) : null}
          {onReset ? (
            <Button size="small" icon={<ResetIcon />} loading={busy === "reset"} disabled={busy !== null} style={{ flex: 1 }} onClick={() => run("reset", onReset)}>
              {locale.resetToDefaults}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Space>
  );

  return (
    <Popover content={panel} trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen}>
      <Button size="small" icon={<SettingsIcon />} aria-label={locale.settings} title={locale.settings} data-testid="settings-button" />
    </Popover>
  );
}
