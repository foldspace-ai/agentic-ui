---
"@foldspace_npm/agentic-ui": minor
---

`ReportCanvas`: every column of the table can be sorted, over all its rows. `table.csv` adds a button for a CSV file. `periods` with `periodId` adds buttons for other periods: a press calls `onPeriodChange({ id })`, and the button is busy until the new data is there. New track events `period_changed` and `downloaded`.
