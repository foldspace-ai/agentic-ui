/** Every word Chart shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const chartLabels = {
  /** The headline's name on a donut, and the sum in a stacked chart's readout. */
  total: "Total",
  /** The last slice of a donut with more than 5. */
  other: "Other",
  /** What a change is against, when the data doesn't say. {name}: the compare series, or the period before. */
  vs: "vs {name}",
  /** The headline as it is read out; its change follows. {label}, {value} */
  headline: "{label}: {value}",
  /** Read for a rise. {percent} */
  deltaUp: "up {percent}",
  /** Read for a fall. {percent} */
  deltaDown: "down {percent}",
  /** Read for no change. */
  noChange: "no change",
  /** When there are more series than it draws. {count} */
  moreSeries: "and {count} more series",
  /** When there are more periods than it draws. {count} */
  morePeriods: "and {count} more periods",
  /** The legend's accessible name. */
  legend: "Series",
  /** A donut's list of slices: its accessible name. */
  slices: "Slices",
  /** A legend key's hint when its series is hidden. {name} */
  show: "Show {name}",
  /** A legend key's hint when its series shows. {name} */
  hide: "Hide {name}",
  /** The hint on the only series that shows: it can't be hidden. */
  lastSeries: "At least one series stays on",
  /** In place of the chart when there are no numbers. */
  noData: "No data for this period.",
  /** The chart's accessible name when there are no numbers. {title} */
  saidNoData: "{title}: no data.",
  /** The chart's kind, as it is read out. */
  lineChart: "Line chart",
  /** The chart's kind, as it is read out. */
  barChart: "Bar chart",
  /** The chart's kind, as it is read out. */
  stackedChart: "Stacked bar chart",
  /** The chart's kind, as it is read out. */
  donutChart: "Donut chart",
  /** What a screen reader hears for lines and bars. {kind}, {title}, {first}, {last}, {name}, {high}, {highValue}, {low}, {lowValue} */
  said: "{kind}: {title}, {first} to {last}. {name} is highest in {high} ({highValue}) and lowest in {low} ({lowValue}).",
  /** Then: the first series from start to end. {change}: deltaUp, deltaDown or noChange. */
  saidChange: "Over the period: {change}.",
  /** Then: the other series. {names} */
  saidOthers: "Also shows {names}.",
  /** What a screen reader hears for a donut. {kind}, {title}, {slices} */
  saidDonut: "{kind}: {title}. {slices}.",
  /** One slice in it. {name}, {percent}, {value} */
  saidSlice: "{name} {percent} ({value})",
  /** Last: where the exact numbers are. */
  saidTable: "The numbers are in the table that follows.",
  /** The hidden table's first column, on lines and bars. */
  period: "Period",
  /** The hidden table's first column, on a donut. */
  slice: "Slice",
  /** The hidden table's value column, on a donut. */
  value: "Value",
  /** The hidden table's share column, on a donut. */
  share: "Share",
};

export const chartParts = [
  "header", "icon", "title", "subtitle", "headline", "value", "delta", "meta", "legend", "key", "plot", "donut", "ring", "slices", "slice", "footer", "footnote", "link",
] as const;
