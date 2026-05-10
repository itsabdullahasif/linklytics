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

describe("GET /:slug", () => {
  it("redirects to the target URL", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const created = (
      await request(app)
        .post("/links")
        .send({ url: "https://example.com/landing", customSlug: "go" })
    ).body;

    const res = await request(app).get(`/${created.slug}`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("https://example.com/landing");
  });

  it("returns 404 for unknown slug", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const res = await request(app).get("/no-such-slug-x");
    expect(res.status).toBe(404);
  });

  it("returns 410 for an expired link", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    const past = new Date(Date.now() - 1000 * 60).toISOString();
    await request(app)
      .post("/links")
      .send({ url: "https://example.com", customSlug: "old", expiresAt: past });

    const res = await request(app).get("/old");
    expect(res.status).toBe(410);
  });

  it("requires the password when set", async (ctx) => {
    if (skipIfNoInfra(ctx)) return;
    await request(app)
      .post("/links")
      .send({
        url: "https://example.com/secret",
        customSlug: "private",
        password: "letmein",
      });

    const noPw = await request(app).get("/private");
    expect(noPw.status).toBe(401);

    const wrongPw = await request(app).get("/private?password=nope");
    expect(wrongPw.status).toBe(401);

    const ok = await request(app).get("/private?password=letmein");
    expect(ok.status).toBe(302);
  });
});
