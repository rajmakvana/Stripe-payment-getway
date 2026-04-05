import amqp, { Channel } from "amqplib";

let channel: Channel;

export const connectRabbitMQ = async () => {
  const connection = await amqp.connect("amqp://raj:123456@localhost");
  channel = await connection.createChannel();

  await channel.assertQueue("payment_queue", { durable: true });
  await channel.assertQueue("webhook_queue", { durable: true });

  console.log("RabbitMQ Connected");
};

export const getChannel = () => {
  if (!channel) throw new Error("RabbitMQ not initialized");
  return channel;
};