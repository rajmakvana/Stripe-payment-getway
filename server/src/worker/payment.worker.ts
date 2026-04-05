import amqp from "amqplib";
import Stripe from "stripe";
import { SubscriptionOrder } from "../models/subscriptionOreder";
import dotenv from "dotenv";
dotenv.config();

export const startWorker = async () => {

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

    const conn = await amqp.connect("amqp://raj:123456@localhost");
    const channel = await conn.createChannel();

    await channel.assertQueue("payment_queue", { durable: true });

    channel.consume("payment_queue", async (msg) => {
        try {
            if (msg) {
                const { orderId, priceId, customer_email, userId } = JSON.parse(msg.content.toString());

                const testClock = await stripe.testHelpers.testClocks.create({
                    frozen_time: Math.floor(Date.now() / 1000),
                });

                // 2️⃣ Create Customer (attach clock)
                const customer = await stripe.customers.create({
                    email: customer_email,
                    test_clock: testClock.id,
                });

                const subscription = await stripe.checkout.sessions.create({
                    mode: "subscription",
                    payment_method_types: ["card"],
                    customer: customer.id,
                    line_items: [
                        {
                            price: priceId,
                            quantity: 1,
                        }
                    ],
                    success_url: "http://localhost:5173/success",
                    cancel_url: "http://localhost:5173/cancel",
                    metadata: {
                        customer_email,
                        userId: userId?.toString()
                    },
                    allow_promotion_codes: true,
                })

                await SubscriptionOrder.updateOne(
                    { _id: orderId },
                    {
                        stripeSessionId: subscription.id,
                        status: "URL_CREATED",
                        paymentUrl: subscription.url,
                        testClockId: testClock.id,
                    }
                );

                console.log("✅ Payment URL generated for:", orderId);

                channel.ack(msg);
            }
        } catch (error) {
            console.error("❌ Error, retrying:", error);
            channel.nack(msg!, false, true);
        }
    });
    console.log("Worker started");
}
