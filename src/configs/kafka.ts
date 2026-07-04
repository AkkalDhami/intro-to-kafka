import { Kafka } from "kafkajs";

export const kafka = new Kafka({
  clientId: "kafka-intro",
  brokers: ["localhost:9092"]
});
