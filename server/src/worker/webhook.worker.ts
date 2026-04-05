import amqp from "amqplib";
import User from "../models/user.model";
import Stripe from "stripe";
import { Invoice } from "../models/invoice.model";
import dotenv from "dotenv";
dotenv.config();


export const startWebhookWorker = async () => {

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

    const connection = await amqp.connect("amqp://raj:123456@localhost");
    const channel = await connection.createChannel();

    await channel.assertQueue("webhook_queue", { durable: true });

    channel.consume("webhook_queue", async (msg) => {
        if (!msg) return;

        try {
            const event = JSON.parse(msg.content.toString());

            const data = event.data.object;

            switch (event.type) {

                // ================================
                // ✅ SUBSCRIPTION CREATED / UPDATED
                // ================================
                case "customer.subscription.created":
                case "customer.subscription.updated": {

                    const sub = data;

                    let user = await User.findOne({ stripeCustomerId: sub.customer });

                    // 🔥 Fallback linking (VERY IMPORTANT)
                    if (!user) {
                        const customer = await stripe.customers.retrieve(sub.customer as string) as any;
                        if (customer.email) {
                            user = await User.findOneAndUpdate(
                                { email: customer.email },
                                { stripeCustomerId: sub.customer },
                                { new: true }
                            );
                            console.log("🔗 Linked user via email:", customer.email);
                        }
                    }

                    if (!user) {
                        console.log("⚠️ No user found for:", sub.customer);
                        break;
                    }

                    await User.findByIdAndUpdate(user._id, {
                        $set: {
                            "subscription.id": sub.id,
                            "subscription.status": sub.status,
                            priceId: sub.items.data[0].price.id,
                            cancelAtPeriodEnd: sub.cancel_at_period_end,
                            currentPeriodStart: new Date(sub.items.data[0].current_period_start * 1000),
                            currentPeriodEnd: new Date(sub.items.data[0].current_period_end * 1000),
                        }
                    });

                    console.log("✅ Subscription synced:", sub.id);
                    break;
                }

                // ================================
                // 💰 PAYMENT SUCCESS (MOST IMPORTANT)
                // ================================
                case "invoice.payment_succeeded": {

                    const invoice = data;

                    const user = await User.findOne({
                        stripeCustomerId: invoice.customer
                    });

                    if (!user) break;

                    // 🔥 Update status
                    await User.findByIdAndUpdate(user._id, {
                        $set: {
                            "subscription.status": "active"
                        }
                    });

                    // 🔥 Prevent duplicate invoice save
                    const existing = await Invoice.findOne({
                        stripeInvoiceId: invoice.id
                    });

                    if (!existing) {
                        await Invoice.create({
                            userId: user._id.toString(),
                            stripeInvoiceId: invoice.id,
                            amount: invoice.amount_paid / 100, // ✅ FIX
                            currency: invoice.currency,
                            hostedUrl: invoice.hosted_invoice_url,
                            pdfUrl: invoice.invoice_pdf,
                            status: invoice.status,
                            createdAt: new Date(invoice.created * 1000),
                        });

                        console.log("💰 Invoice stored:", invoice.id);
                    }

                    break;
                }

                // ================================
                // ❌ PAYMENT FAILED
                // ================================
                case "invoice.payment_failed": {

                    const invoice = data;

                    await User.findOneAndUpdate(
                        { stripeCustomerId: invoice.customer },
                        {
                            $set: {
                                "subscription.status": "past_due"
                            }
                        }
                    );

                    console.log("❌ Payment failed:", invoice.id);
                    break;
                }

                // ================================
                // 🧾 CHECKOUT SESSION LINKING
                // ================================
                case "checkout.session.completed": {

                    const session = data;

                    // 🔗 Link customer to user via userId (preferred) or email (fallback)
                    const userIdFromMeta = session.metadata?.userId;
                    const customerEmail = session.customer_details?.email;

                    if (session.customer && (userIdFromMeta || customerEmail)) {
                        await User.findOneAndUpdate(
                            {
                                $or: [
                                    { _id: userIdFromMeta },
                                    { email: customerEmail }
                                ]
                            },
                            { $set: { stripeCustomerId: session.customer } }
                        );
                        console.log("🔗 Linked via checkout:", userIdFromMeta || customerEmail);
                    }

                    // ⬆️ Handle subscription upgrade: proration was paid, now switch the plan
                    if (session.metadata?.action === "upgrade") {
                        const { subscriptionId, subscriptionItemId, newPriceId, userId } = session.metadata;

                        try {
                            // Apply the plan switch — proration_behavior: none because diff was already paid
                            const updatedSub = await stripe.subscriptions.update(subscriptionId, {
                                items: [{ id: subscriptionItemId, price: newPriceId }],
                                proration_behavior: "none",
                            });

                            // Sync new priceId and the perfectly updated start/end dates immediately!
                            await User.findByIdAndUpdate(userId, {
                                $set: {
                                    priceId: newPriceId,
                                    "subscription.status": "active",
                                    currentPeriodStart: new Date(updatedSub.items.data[0].current_period_start * 1000),
                                    currentPeriodEnd: new Date(updatedSub.items.data[0].current_period_end * 1000)
                                },
                            });

                            console.log(`⬆️ Subscription upgraded: ${subscriptionId} -> ${newPriceId}`);
                        } catch (upgradeErr) {
                            console.error("❌ Failed to upgrade subscription after payment:", upgradeErr);
                        }
                    }

                    break;
                }

                // ================================
                // 🛑 SUBSCRIPTION CANCELLED
                // ================================
                case "customer.subscription.deleted": {

                    const sub = data;

                    await User.findOneAndUpdate(
                        { stripeCustomerId: sub.customer },
                        {
                            $set: {
                                "subscription.status": "cancelled",
                                cancelAtPeriodEnd: false
                            }
                        }
                    );

                    console.log("🛑 Subscription cancelled:", sub.id);
                    break;
                }

                default:
                    console.log("⚠️ Unhandled event:", event.type);
            }

            channel.ack(msg);

        } catch (err) {
            console.error("❌ Webhook Error:", err);
            channel.nack(msg, false, false); // discard bad message
        }
    });

    console.log("🚀 Webhook worker started");
};