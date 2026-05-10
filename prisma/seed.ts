import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const sampleSlugs = [
    { slug: "demo", url: "https://example.com" },
    { slug: "search", url: "https://duckduckgo.com" },
    { slug: "docs", url: "https://nodejs.org/en/docs" },
  ];

  for (const item of sampleSlugs) {
    await prisma.link.upsert({
      where: { slug: item.slug },
      update: { url: item.url },
      create: { slug: item.slug, url: item.url },
    });
  }

  // Add a few sample clicks for the demo slug so analytics has something to show.
  const demo = await prisma.link.findUnique({ where: { slug: "demo" } });
  if (demo) {
    const now = new Date();
    const clicks = Array.from({ length: 12 }, (_, i) => ({
      linkId: demo.id,
      occurredAt: new Date(now.getTime() - i * 1000 * 60 * 60 * 6),
      country: ["US", "DE", "IN", "Unknown"][i % 4],
      referrer: i % 2 === 0 ? "https://news.example/article" : null,
      userAgent: "seed/1.0",
    }));
    await prisma.click.createMany({ data: clicks });
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
