/** Every word ReportCanvas and its card show or read out (English defaults). "{name}" placeholders; a function works too. */
export const reportLabels = {
  /** The badge above the title when data.eyebrow is not set. */
  eyebrow: "Report",
  /** Beside the period. {when}: data.updated. */
  updated: "Updated {when}",
  /** The accessible name of the buttons for the periods. */
  periods: "Period",
  /** The accessible name of the tabs to the sections. */
  sections: "Report sections",
  /** The headline numbers' section. */
  overview: "Overview",
  /** The chart's section when it is a line. */
  trend: "Trend",
  /** The chart's section when it has bars. */
  chart: "Chart",
  /** The table's tab; its section has the table's own title. */
  breakdown: "Breakdown",
  /** The findings' section. */
  insights: "Insights",
  /** A headline number's accessible name. {label}, {value} */
  kpi: "{label}: {value}",
  /** A sparkline's accessible name. {label} */
  sparkline: "{label} trend",
  /** Read for a rise. {percent} */
  deltaUp: "up {percent}",
  /** Read for a fall. {percent} */
  deltaDown: "down {percent}",
  /** Read for no change. */
  noChange: "no change",
  /** Under a table with one row more than it shows. {n} */
  moreRow: "{n} more row",
  /** Under a table with more rows than it shows. {n} */
  moreRows: "{n} more rows",
  /** After the headline numbers or the findings when there are more than 8. {count} */
  notShown: "and {count} more",
  /** Under a chart with more series than it draws. {count} */
  moreSeries: "and {count} more series",
  /** Under a table with more columns than it shows. {count} */
  moreColumns: "and {count} more columns",
  /** The ways a column of the table can be sorted. Read out. */
  highToLow: "high to low",
  lowToHigh: "low to high",
  aToZ: "A to Z",
  zToA: "Z to A",
  /** Read out after sorting. {column}, {order} */
  sorted: "Sorted by {column}, {order}.",
  /** Read out after going back to the data's order. */
  unsorted: "Rows as listed.",
  /** With table.csv: the button (table.csv.label wins), what is read out once the file is there, and what shows when it failed. {name} */
  csv: "Download CSV",
  csvDone: "{name} downloaded",
  csvFailed: "The file couldn't be made. Try again.",
  /** The link to the rest of a table's rows. */
  seeAll: "See all",
  /** In a table, where a value is missing. */
  noValue: "–",
  /** Read before a positive finding. */
  positive: "Good news: ",
  /** Read before a negative finding. */
  negative: "Needs attention: ",
  /** Read before a neutral finding. */
  neutral: "Note: ",
  /** The report's last line. */
  askMe: "Ask me about any number in this report.",
  /** Where the canvas has no room (under 520 px): the line under its title. */
  onComputer: "Open on a computer",
  /** The card's button while the report is closed. */
  open: "Open",
  /** The card's button while it is open. */
  opened: "Opened",
  /** The card's line while it is open. */
  openBeside: "Open beside the chat",
  /** The button's accessible name. {action}: open or opened; {title} */
  openName: "{action} {title}",
  /** What a change is against in the chart's readout. {name}: the compare series. */
  vs: "vs {name}",
  /** In place of the chart when there are no numbers. */
  noData: "No data for this period.",
  /** The chart's accessible name when there are no numbers. {title} */
  saidNoData: "{title}: no data.",
  /** The chart's kind, as it is read out. */
  lineChart: "Line chart",
  /** The chart's kind, as it is read out. */
  barChart: "Bar chart",
  /** What a screen reader hears for the chart. {kind}, {title}, {first}, {last}, {name}, {high}, {highValue}, {low}, {lowValue} */
  said: "{kind}: {title}, {first} to {last}. {name} is highest in {high} ({highValue}) and lowest in {low} ({lowValue}).",
  /** Then: the first series from start to end. {change}: deltaUp, deltaDown or noChange. */
  saidChange: "Over the period: {change}.",
  /** Then: the other series. {names} */
  saidOthers: "Also shows {names}.",
  /** Last: where the exact numbers are. */
  saidTable: "The numbers are in the table that follows.",
  /** The chart's hidden table: its first column. */
  period: "Period",
};

export const reportParts = [
  "page", "eyebrow", "title", "meta", "period", "periods", "updated", "summary", "link", "nav", "tab", "section", "heading",
  "kpis", "kpi", "kpiLabel", "value", "delta", "vs", "sparkline", "chart", "chartTitle", "legend", "key", "plot",
  "table", "sort", "row", "more", "csv", "insights", "insight", "insightTitle", "insightDetail", "foot",
] as const;
