import { afterEach, describe, expect, it, vi } from "vitest";
const fixture = {
  cases: [{ case_id: "11-00" }],
  showcase_ids: ["11-00"],
  simulations: { "11-00": { meta: { case_id: "11-00" } } },
  benchmarks: { run_count: 450 },
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});
describe("live service and offline failure handling", () => {
  it("loads live case metadata and decisions", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ cases: fixture.cases })),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify(fixture.simulations["11-00"])),
        ),
    );
    const client = await import("./client");
    expect((await client.fetchCases()).source).toBe("live");
    expect((await client.fetchSimulation("11-00", "live")).source).toBe("live");
  });
  it("uses the actual saved bundle when the server is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(new Response(JSON.stringify(fixture))),
    );
    const client = await import("./client");
    expect((await client.fetchCases()).source).toBe("offline");
    expect(
      (await client.fetchSimulation("11-00", "offline")).simulation.meta
        .case_id,
    ).toBe("11-00");
  });
  it("reports unsupported offline sectors instead of fabricating data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture))),
    );
    const client = await import("./client");
    await expect(client.fetchSimulation("11-01", "offline")).rejects.toThrow(
      "needs the Python API",
    );
  });
  it("marks a saved response as offline after a live simulation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ detail: "Unavailable" }), {
            status: 503,
          }),
        )
        .mockResolvedValueOnce(new Response(JSON.stringify(fixture))),
    );
    const client = await import("./client");
    expect((await client.fetchSimulation("11-00", "live")).source).toBe(
      "offline",
    );
  });
});

describe("custom scenario calculations", () => {
  it("posts all supplied inputs and returns the calculated custom plan", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ meta: { case_id: "11-00", custom_inputs: true } })));
    vi.stubGlobal("fetch", fetch);
    const client = await import("./client");
    const edits = { capacity: 25, crates: [{ crate_id: 1, weight: 2, value: 15 }], roads: [{ road_no: 2, minutes: 9 }] };
    const result = await client.runCustomSimulation("11-00", edits);
    expect(result.meta.custom_inputs).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("/api/simulate/11-00");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual(edits);
  });
  it("preserves validation errors instead of substituting offline results", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Capacity is too large" }), { status: 422 }));
    vi.stubGlobal("fetch", fetch);
    const client = await import("./client");
    await expect(client.runCustomSimulation("11-00", { capacity: 999, crates: [], roads: [] })).rejects.toThrow("Capacity is too large");
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("explains how to enable edited calculations when the API is offline", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetch);
    const client = await import("./client");
    await expect(client.runCustomSimulation("11-00", { capacity: 25, crates: [], roads: [] })).rejects.toThrow("Start ./start_ui.sh");
    expect(fetch).toHaveBeenCalledOnce();
  });
});
