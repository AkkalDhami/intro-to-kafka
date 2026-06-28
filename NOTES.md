# Kafka

Apache Kafka is an event streaming platform.

## 1. Why Kafka Exists

Imagine you're building an ecommerce website.

#### Without Kafka:

```
Client
   |
   v
API Server
   |
   +--> Save Order
   |
   +--> Send Email
   |
   +--> Update Inventory
   |
   +--> Notify Warehouse
   |
   +--> Generate Invoice
```

One API request does everything.

#### Problems:

- Slow response
- If email fails → API fails
- Hard to scale
- Tight coupling(highly dependent on each other)

Now imagine there are 1000 orders per second.

Your API has to

```
1000 Database writes
1000 Emails
1000 Inventory updates
1000 Notifications
1000 Invoices
```

Everything becomes overloaded.

#### With Kafka:

Instead of doing everything immediately:

```
  Client
    |
    v
   API
    |
    v
  Kafka
```

The API simply says:

> "Someone placed an order."

Kafka stores that event.

Later...
```
Kafka

    |
    +------> Email Service

    |
    +------> Inventory Service

    |
    +------> Analytics Service

    |
    +------> Warehouse Service

    |
    +------> Billing Service
```

Each service works independently.

---

Think of Kafka as a giant post office.

Instead of calling everyone directly,

you drop a letter into a mailbox.

Anyone interested can collect it later.

- Kafka does not process data.
- It only stores and delivers messages.

## 2. Real Life Analogy(Instagram)

When someone uploads a photo:

```
Upload API
```
#### does NOT immediately

- generate thumbnails
- notify followers
- update search
- run AI moderation

#### Instead:

```
Upload API
  |
  ↓
Kafka
```

Then

```
Thumbnail Service
     |
     ↓
Notification Service
     |
     ↓
Search Index
     |
     ↓
AI Moderation
     |
     ↓
Analytics
```

Each service works separately.


## 3. Core Vocabulary

Before writing any code, you only need to know these six terms.

### 1. Producer

Produces messages.

**Example:**

```ts
producer.send({
  topic: "orders",
  message: ...
})
```

### 2. Consumer

Reads messages.

```
Kafka
  |
  ↓
Consumer
```

### 3. Topic

Think of a topic as a folder.

```
orders

payments

emails

notifications
```

Messages are grouped into topics.

### 4. Message

Actual data.

```json
{
  "userId": 10,
  "product": "Laptop"
}
```

### 5. Broker

Kafka server.

```
Broker

stores

messages
```

### 6. Offset

Every message gets a unique position.

```
Message A

Offset 0

Message B

Offset 1

Message C

Offset 2
```

Consumers remember the last offset they processed, allowing them to resume where they left off.


#### A Complete Flow

```
  Node API
      |
      | Producer
      |
      v
+-------------------+
|       Kafka       |
|                   |
| Topic: orders     |
+-------------------+
      |
      |
      +------------------+
      |                  |
      v                  v
Email Consumer     Inventory Consumer
      |                  |
      v                  v
Send Email        Update Stock
```

Notice that the producer doesn't know who is consuming the message. It only writes to the <Code>orders</Code> topic.


Kafka is an event log where producers write events and consumers read them independently.

It's not a database, not an API framework, and not a replacement for your backend. It's the communication backbone between different parts of your system.