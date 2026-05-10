export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "LinkLytics API",
    version: "0.1.0",
    description:
      "URL shortener with click analytics, Redis caching, and rate limiting.",
  },
  servers: [{ url: process.env.BASE_URL ?? "http://localhost:3000" }],
  paths: {
    "/healthz": {
      get: {
        tags: ["meta"],
        summary: "Health check (DB + Redis ping)",
        responses: {
          "200": {
            description: "Healthy",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Health" } } },
          },
        },
      },
    },
    "/links": {
      post: {
        tags: ["links"],
        summary: "Create a short link",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/CreateLinkInput" } },
          },
        },
        responses: {
          "201": {
            description: "Created",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Link" } } },
          },
          "400": { description: "Invalid input" },
          "409": { description: "Slug taken" },
          "429": { description: "Rate limited" },
        },
      },
    },
    "/links/{id}": {
      get: {
        tags: ["links"],
        summary: "Get link by ID",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Link",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Link" } } },
          },
          "404": { description: "Not found" },
        },
      },
      delete: {
        tags: ["links"],
        summary: "Delete a link",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "204": { description: "Deleted" },
          "404": { description: "Not found" },
        },
      },
    },
    "/links/{id}/stats": {
      get: {
        tags: ["analytics"],
        summary: "Aggregate click stats",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          {
            name: "groupBy",
            in: "query",
            schema: { type: "string", enum: ["day", "country", "referrer"], default: "day" },
          },
        ],
        responses: {
          "200": {
            description: "Stats",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Stats" } } },
          },
          "404": { description: "Not found" },
        },
      },
    },
    "/{slug}": {
      get: {
        tags: ["redirect"],
        summary: "Redirect to the target URL",
        parameters: [
          { name: "slug", in: "path", required: true, schema: { type: "string" } },
          { name: "password", in: "query", schema: { type: "string" } },
        ],
        responses: {
          "302": { description: "Redirect to target" },
          "401": { description: "Password required or wrong" },
          "404": { description: "Slug not found" },
          "410": { description: "Expired" },
        },
      },
    },
  },
  components: {
    schemas: {
      Health: {
        type: "object",
        properties: {
          status: { type: "string", example: "ok" },
          db: { type: "string", example: "ok" },
          redis: { type: "string", example: "ok" },
        },
      },
      CreateLinkInput: {
        type: "object",
        required: ["url"],
        properties: {
          url: { type: "string", format: "uri" },
          customSlug: { type: "string", pattern: "^[A-Za-z0-9_-]{3,30}$" },
          expiresAt: { type: "string", format: "date-time" },
          password: { type: "string" },
        },
      },
      Link: {
        type: "object",
        properties: {
          id: { type: "string" },
          slug: { type: "string" },
          shortUrl: { type: "string" },
          url: { type: "string" },
          expiresAt: { type: "string", format: "date-time", nullable: true },
          createdAt: { type: "string", format: "date-time" },
          passwordProtected: { type: "boolean" },
        },
      },
      Stats: {
        type: "object",
        properties: {
          totalClicks: { type: "integer" },
          groupBy: { type: "string", enum: ["day", "country", "referrer"] },
          windowDays: { type: "integer" },
          breakdown: {
            type: "array",
            items: {
              type: "object",
              properties: {
                key: { type: "string" },
                count: { type: "integer" },
              },
            },
          },
        },
      },
    },
  },
};
