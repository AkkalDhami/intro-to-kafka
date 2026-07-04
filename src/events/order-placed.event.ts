export type OrderPlacedEvent = {
  enventId: string;
  eventType: "ORDER_PLACED";
  orderId: string;
  userId: string;
  amount: number;
  createdAt: string;
};

export const ORDER_PLACED_TOPIC = "orders.placed";

export function createOrderPlacedEvent(): OrderPlacedEvent {
  const userId = `user_${Math.floor(Math.random() * 100).toString()}`;

  return {
    enventId: crypto.randomUUID(),
    eventType: "ORDER_PLACED",
    orderId: `order_${Math.floor(Math.random() * 100).toString()}`,
    userId,
    amount: Math.floor(Math.random() * 100 + 1000),
    createdAt: new Date().toISOString()
  };
}
