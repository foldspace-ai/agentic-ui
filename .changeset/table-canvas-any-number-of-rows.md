---
"@foldspace_npm/agentic-ui": minor
---

`TableCanvas` takes any number of rows. It stopped at 200 and said the rest wouldn't be sent; now it holds, checks and sends them all, and shows 50 on a page with arrows under the rows. The filters, the order, "select all", Review and Submit take the rows of every page, and the arrow keys go on to the next page. `screen()` names the rows of the page that shows, with `page` and `pages`. The `notShownRows` label is gone; `range`, `previous`, `next` and `pages` are new.
