/** Every word KpiTiles shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const kpiLabels = {
  /** A tile's accessible name. {label}, {value} */
  tile: "{label}: {value}",
  /** The sparkline's accessible name. {label} */
  trend: "{label} trend",
  /** Read before a rising delta. */
  deltaUp: "Up",
  /** Read before a falling delta. */
  deltaDown: "Down",
  /** Read before a zero delta. */
  noChange: "No change",
  /** Under the tiles when there are more than 6. {count} */
  notShown: "and {count} more",
};

export const kpiParts = ["header", "icon", "title", "subtitle", "grid", "tile", "label", "value", "row", "delta", "vs", "sparkline", "footer", "footnote", "link"] as const;
