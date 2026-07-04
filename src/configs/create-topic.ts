import { kafka } from "./kafka";
import { ORDER_PLACED_TOPIC } from "@/events/order-placed.event";
import { logger } from "@/utils/logger";

const admin = kafka.admin();

async function main() {
  await admin.connect();

  await admin.createTopics({
    topics: [
      {
        topic: ORDER_PLACED_TOPIC,
        numPartitions: 3,
        replicationFactor: 1
      }
    ]
  });

  logger.info(`Topics created: ${ORDER_PLACED_TOPIC}`);
  await admin.disconnect();
}

main().catch(async e => {
  logger.error(e);
  await admin.disconnect();
  process.exit(1);
});
