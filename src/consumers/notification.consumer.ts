import { kafka } from "@/configs/kafka";
import {
  ORDER_PLACED_TOPIC,
  OrderPlacedEvent
} from "@/events/order-placed.event";
import { logger } from "@/utils/logger";

const consumer = kafka.consumer({ groupId: "notification-group" });

async function main() {
  await consumer.connect();
  logger.info("Notification consumer connected");

  await consumer.subscribe({
    topic: ORDER_PLACED_TOPIC,
    fromBeginning: true
  });

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const event = JSON.parse(
        message?.value?.toString() || "{}"
      ) as OrderPlacedEvent;

      logger.info(`topic: ${topic}`)

      logger.info(
        `notification | partition: ${partition} | offset: ${message.offset}`
      );

      logger.info(
        `send  email for ${event.eventType}: ${event.orderId} to user:${event.userId}`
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
