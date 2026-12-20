// window.KPI_DATA for the static fixture pages (the same data as the unit tests).
import { fixtures } from "../../../src/components/kpi-tiles/fixtures.ts";
(window as unknown as { KPI_DATA: unknown }).KPI_DATA = fixtures.default;
