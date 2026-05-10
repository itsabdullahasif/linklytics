import { describe, it, expect } from "vitest";
import request from "supertest";
import { app, infraReadyState } from "./helpers";
import { drainClickQueue } from "../src/services/clickService";

function skipIfNoInfra(ctx: { skip: () => void }): boolean {
  if (!infraReadyState.ready) {
    ctx.skip();
    return true;
  }
  return false;
}

describe("GET /links/:id/stats", () => {
  it("returns stats grouped by day after redirects", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const created = (
      await request(app)
        .post("/links")
        .send({ url: "https://example.com", customSlug: "stats-day" })
    ).body;

    await request(app).get("/stats-day");
    await request(app).get("/stats-day");
    await request(app).get("/stats-day");

    await drainClickQueue();

    const res = await request(app).get(`/links/${created.id}/stats?groupBy=day`);
    expect(res.status).toBe(200);
    expect(res.body.totalClicks).toBe(3);
    expect(res.body.groupBy).toBe("day");
    expect(res.body.breakdown.length).toBeGreaterThanOrEqual(1);
  });

  it("supports country grouping", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const created = (
      await request(app)
        .post("/links")
        .send({ url: "https://example.com", customSlug: "stats-country" })
    ).body;

    await request(app).get("/stats-country").set("cf-ipcountry", "US");
    await request(app).get("/stats-country").set("cf-ipcountry", "DE");
    await request(app).get("/stats-country").set("cf-ipcountry", "US");

    await drainClickQueue();

    const res = await request(app).get(
      `/links/${created.id}/stats?groupBy=country`,
    );
    expect(res.status).toBe(200);
    expect(res.body.totalClicks).toBe(3);
    const us = res.body.breakdown.find((b: { key: string }) => b.key === "US");
    expect(us?.count).toBe(2);
  });

  it("returns 404 for unknown link id", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app).get("/links/does-not-exist/stats");
    expect(res.status).toBe(404);
  });

  it("rejects bad groupBy", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const created = (
      await request(app).post("/links").send({ url: "https://example.com" })
    ).body;
    const res = await request(app).get(
      `/links/${created.id}/stats?groupBy=bogus`,
    );
    expect(res.status).toBe(400);
  });
});
