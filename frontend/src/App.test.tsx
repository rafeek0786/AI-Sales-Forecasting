import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { dateLabel, observedGrowth } from "./format";
import type { State } from "./types";
const fixture: State = {
  csrf_token: "test-only",
  dataset: {
    id: "test-data",
    source: "synthetic_demo",
    name: "Explicit synthetic fixture",
    rows: 240,
    columns: ["date", "revenue", "product"],
    date_start: "2025-01-01",
    date_end: "2025-08-28",
  },
  scope: {
    product: "All products",
    start: "2025-01-01",
    end: "2025-08-28",
    horizon: 30,
    missing: "Reject gaps",
    currency: "Revenue units",
  },
  summary: {
    revenue: 600,
    mean_daily_revenue: 300,
    transactions: 2,
    units: null,
    observed_days: 240,
    calendar_days: 240,
    missing_days: 0,
  },
  history: [
    { timestamp: "2025-01-01", revenue: 200, observed: true },
    { timestamp: "2025-01-02", revenue: 400, observed: true },
  ],
  analytics: { monthly: [], yearly: [], products: [], weekday: [] },
  forecast: null,
  history_error: null,
  filters: {
    products: ["All products"],
    date_start: "2025-01-01",
    date_end: "2025-08-28",
  },
  limitations: ["Test fixture only"],
};
function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/api/transactions")
        ? json({
            items: [
              { date: "2025-01-01", revenue: 200, product: "Test product" },
            ],
            total: 1,
            page: 1,
            pages: 1,
          })
        : json(structuredClone(fixture)),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("Grounded sales workspace", () => {
  it("shows the exact MarketMind brand in the header and browser title", async () => {
    render(<App />);
    const brand = "MarketMind AI – Small Business Sales Intelligence Platform";
    const home = await screen.findByRole("button", { name: `${brand} overview` });
    expect(home).toHaveTextContent(brand);
    expect(document.title).toBe(brand);
  });
  it("labels the dataset and never invents a forecast before evaluation", async () => {
    render(<App />);
    await screen.findByRole("heading", {
      name: "A sharper perspective on revenue.",
    });
    expect(screen.getAllByText(/synthetic/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not computed/i).length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Run forecast evaluation" }),
    ).toBeEnabled();
  });
  it("requires applying a changed horizon before evaluating and uses CSRF", async () => {
    render(<App />);
    await screen.findByRole("heading", {
      name: "A sharper perspective on revenue.",
    });
    fireEvent.change(screen.getByLabelText("Forecast horizon"), {
      target: { value: "14" },
    });
    expect(
      screen.getByRole("button", { name: "Run forecast evaluation" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Apply scope" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/config",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "X-CSRF-Token": "test-only" }),
        }),
      ),
    );
  });
  it("shows an API failure instead of manufacturing a dataset", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ detail: "Local server unavailable" }, 503)),
    );
    render(<App />);
    expect(await screen.findByText("Local server unavailable")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Run forecast evaluation" }),
    ).not.toBeInTheDocument();
  });
  it("supports keyboard closing the import dialog and restores focus", async () => {
    render(<App />);
    const button = await screen.findByRole("button", { name: "Import CSV" });
    button.focus();
    fireEvent.click(button);
    expect(
      await screen.findByRole("dialog", { name: "Import sales dataset" }),
    ).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });
  it("loads bounded transaction records from the applied scope", async () => {
    render(<App />);
    await screen.findByRole("heading", {
      name: "A sharper perspective on revenue.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Reports & data" }));
    expect(await screen.findByText("Test product")).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("page_size=10"),
      expect.anything(),
    );
  });
  it("does not calculate growth from missing observations or zero denominators", () => {
    expect(
      observedGrowth(
        Array.from({ length: 56 }, () => ({ revenue: 0, observed: true })),
      ),
    ).toBeNull();
    const rows = Array.from({ length: 56 }, () => ({
      revenue: 100,
      observed: true,
    }));
    rows[4].observed = false;
    expect(observedGrowth(rows)).toBeNull();
    expect(
      observedGrowth(
        Array.from({ length: 56 }, (_, i) => ({
          revenue: i < 28 ? 100 : 200,
          observed: true,
        })),
      ),
    ).toBe(100);
  });
  it("preserves naive calendar timestamps as UTC", () => {
    expect(dateLabel("2025-01-01T00:00:00", true)).toBe("01 Jan 2025");
  });
  it("keeps import failures visible inside the keyboard-contained dialog", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => String(input)==="/api/upload" ? json({detail:"Invalid ISO date; data preserved"},422) : json(structuredClone(fixture))));
    render(<App/>);
    const trigger=await screen.findByRole("button",{name:"Import CSV"});
    trigger.focus();fireEvent.click(trigger);
    const dialog=screen.getByRole("dialog",{name:"Import sales dataset"});
    const close=screen.getByRole("button",{name:"Close import dialog"});expect(close).toHaveFocus();
    fireEvent.change(screen.getByLabelText("Sales dataset CSV"),{target:{files:[new File(["date,revenue\ninvalid,3"],"invalid.csv",{type:"text/csv"})]}});
    const submit=screen.getByRole("button",{name:"Validate & import"});
    fireEvent.keyDown(document,{key:"Tab",shiftKey:true});expect(submit).toHaveFocus();
    fireEvent.submit(submit.closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid ISO date; data preserved");
    expect(dialog).toContainElement(screen.getByRole("alert"));
    fireEvent.keyDown(document,{key:"Escape"});expect(trigger).toHaveFocus();
  });

});
