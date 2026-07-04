import { kafka } from "@/configs/kafka";
import {
  ORDER_PLACED_TOPIC,
  OrderPlacedEvent
} from "@/events/order-placed.event";
import { logger } from "@/utils/logger";

const consumer = kafka.consumer({ groupId: "analytics-group" });

async function main() {
  await consumer.connect();
  logger.info("Analytics consumer connected");

  await consumer.subscribe({
    topic: ORDER_PLACED_TOPIC,
    fromBeginning: true
  });

  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const event = JSON.parse(
        message?.value?.toString() || "{}"
      ) as OrderPlacedEvent;

      logger.info(
        `analytics | partition: ${partition} | offset: ${message.offset}`
      );

      logger.info(
        `Track revenue: $${event.amount} for ${event.eventType}: ${event.orderId} for user:${event.userId}`
      );
    }
  });
}

process.on("SIGINT", async () => {
  await consumer.disconnect();
  process.exit(0);
});

main().catch(async e => {
  logger.error(e);
  await consumer.disconnect();
  process.exit(1);
});
