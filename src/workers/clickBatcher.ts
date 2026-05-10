import { drainClickQueue } from "../services/clickService";
import { logger } from "../lib/logger";

const BATCH_INTERVAL_MS = Number(process.env.BATCH_INTERVAL_MS ?? 5000);
const BATCH_SIZE = Number(process.env.BATCH_SIZE ?? 200);

let timer: NodeJS.Timeout | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return; // skip overlapping ticks
  running = true;
  try {
    const written = await drainClickQueue(BATCH_SIZE);
    if (written > 0) {
      logger.debug({ written }, "click batch flushed");
    }
  } finally {
    running = false;
  }
}

export function startClickBatcher(): void {
  if (timer) return;
  timer = setInterval(() => {
    void tick();
  }, BATCH_INTERVAL_MS);
  logger.info({ intervalMs: BATCH_INTERVAL_MS, batchSize: BATCH_SIZE }, "click batcher started");
}

export function stopClickBatcher(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info("click batcher stopped");
  }
}
