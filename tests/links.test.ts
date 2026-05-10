import { describe, it, expect } from "vitest";
import request from "supertest";
import { app, infraReadyState } from "./helpers";

function skipIfNoInfra(ctx: { skip: () => void }): boolean {
  if (!infraReadyState.ready) {
    ctx.skip();
    return true;
  }
  return false;
}

describe("POST /links", () => {
  it("creates a short link with auto slug", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app)
      .post("/links")
      .send({ url: "https://example.com/some-very-long-target" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      url: "https://example.com/some-very-long-target",
      passwordProtected: false,
    });
    expect(res.body.slug).toMatch(/^[A-Za-z0-9]{8}$/);
    expect(res.body.shortUrl.endsWith(res.body.slug)).toBe(true);
  });

  it("accepts a custom slug", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app)
      .post("/links")
      .send({ url: "https://example.com", customSlug: "my-link-1" });
    expect(res.status).toBe(201);
    expect(res.body.slug).toBe("my-link-1");
  });

  it("rejects an invalid custom slug", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app)
      .post("/links")
      .send({ url: "https://example.com", customSlug: "no" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("validation_error");
  });

  it("rejects a duplicate custom slug", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    await request(app)
      .post("/links")
      .send({ url: "https://example.com", customSlug: "dupe" });
    const res = await request(app)
      .post("/links")
      .send({ url: "https://other.example", customSlug: "dupe" });
    expect(res.status).toBe(409);
  });

  it("rejects a non-URL", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app).post("/links").send({ url: "not a url" });
    expect(res.status).toBe(400);
  });
});

describe("GET /links/:id", () => {
  it("returns the link by id", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const created = (await request(app).post("/links").send({ url: "https://example.com" }))
      .body;
    const res = await request(app).get(`/links/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.id);
  });

  it("404 on unknown id", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app).get("/links/does-not-exist");
    expect(res.status).toBe(404);
  });
});

describe("DELETE /links/:id", () => {
  it("deletes the link", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const created = (await request(app).post("/links").send({ url: "https://example.com" }))
      .body;
    const del = await request(app).delete(`/links/${created.id}`);
    expect(del.status).toBe(204);
    const after = await request(app).get(`/links/${created.id}`);
    expect(after.status).toBe(404);
  });
});
