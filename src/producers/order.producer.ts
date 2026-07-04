import { kafka } from "@/configs/kafka";
import {
  createOrderPlacedEvent,
  ORDER_PLACED_TOPIC
} from "@/events/order-placed.event";
import { logger } from "@/utils/logger";

const producer = kafka.producer();

let orderNo = 1;

async function main() {
  await producer.connect();

  logger.info("Order producer connected");

  setInterval(async () => {
    const event = createOrderPlacedEvent();
    await producer.send({
      topic: ORDER_PLACED_TOPIC,
      messages: [
        {
          key: `order-${orderNo++}`,
          value: JSON.stringify(event)
        }
      ]
    });

    logger.info(
      `produced ${event.eventType}: ${event.orderId} for user:${event.userId}`
    );
  }, 2000);
}

process.on("SIGINT", async () => {
  await producer.disconnect();
  process.exit(0);
});

main().catch(async e => {
  logger.error(e);
  await producer.disconnect();
  process.exit(1);
});
