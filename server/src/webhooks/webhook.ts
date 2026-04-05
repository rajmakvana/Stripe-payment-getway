import express, { Request, Response, Router } from "express";
import stripe from "../config/stripe";
import Order from "../models/order.model";
import User from "../models/user.model";


const router = Router();

// router.post("/", express.raw({ type: "application/json" }), async (req: Request, res: Response) => {

//     const sig = req.headers["stripe-signature"];
//     let event;

//     try {
//         event = stripe.webhooks.constructEvent(req.body, sig!, process.env.STRIPE_WEBHOOK_SECRET!);
//     } catch (error: any) {
//         console.log("Webhook error", error.message);
//         return res.status(400).json({ error: error.message });
//     }

//     if (event.type === "checkout.session.completed") {
//         const session = event.data.object;
//         const orderId = session.metadata?.orderId;
//         const order = await Order.findById(orderId);

//         if (order) {
//             order.status = "paid";
//             order.paymentIntentId = session.payment_intent as string;
//             order.amount = session.amount_total!;
//             await order.save();
//         }
//     }

//     switch (event.type) {
//         case "checkout.session.completed":
//             const session = event.data.object as any;
//             console.log("Checkout session completed", session);
//             break;
//         case "payment_intent.payment_failed":
//             const paymentIntent = event.data.object as any;
//             console.log("Payment intent failed", paymentIntent);
//             break;
//         case "payment_intent.processing":
//             const paymentIntentProcessing = event.data.object as any;
//             console.log("Payment intent processing", paymentIntentProcessing);
//             break;
//         case "invoice.payment_succeeded":
//             const invoice = event.data.object as any;
//             console.log("Invoice payment succeeded", invoice);
//             break;
//         default:  
//             console.log("Unknown event type", event.type);
//             break;
//     }

//     res.json({ message: "Webhook received" });
// });

router.post("/", express.raw({ type: "application/json" }), async (req: Request, res: Response) => {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
        event = stripe.webhooks.constructEvent(req.body, sig!, process.env.STRIPE_WEBHOOK_SECRET!);
    } catch (error: any) {
        console.log("Webhook error", error.message);
        return res.status(400).json({ error: error.message });
    }

    switch (event.type) {
        case 'checkout.session.completed': {
            const session = event.data.object as any;
            const subscription = await stripe.subscriptions.retrieve(session.subscription);

            const subscriptionData = {
                stripeCustomerId: session.customer,
                subscription: {
                    id: subscription.id,
                    status: subscription.status,
                },
                priceId: subscription.items.data[0].price.id,
                cancelAtPeriodEnd: subscription.cancel_at_period_end,
            };

            await User.findOneAndUpdate(
                { email: session.customer_details.email },
                { $set: subscriptionData },
                { upsert: true }
            );
            break;
        }


        case 'customer.subscription.updated': {
            const subscription = event.data.object as any;
            await User.findOneAndUpdate(
                { stripeCustomerId: subscription.customer },
                {
                    $set: {
                        'subscription.status': subscription.status,
                        priceId: subscription.items.data[0].price.id,
                        cancelAtPeriodEnd: subscription.cancel_at_period_end,
                        currentPeriodEnd: new Date(subscription.items.data[0].current_period_end * 1000),
                        currentPeriodStart: new Date(subscription.items.data[0].current_period_start * 1000),
                    }
                }
            );
            break;
        }


        case 'invoice.paid': {
            const invoice = event.data.object as any;
            if (invoice.subscription) {
                const subscription = await stripe.subscriptions.retrieve(invoice.subscription);
                
                if ('deleted' in subscription) {
                    console.log("Subscription is deleted", subscription.id);
                    break;
                }

                await User.findOneAndUpdate(
                    { stripeCustomerId: invoice.customer },
                    {
                        $set: {
                            'subscription.status': subscription.status,
                            priceId: subscription.items.data[0].price.id,
                            currentPeriodEnd: new Date(subscription.items.data[0].current_period_end * 1000),
                            currentPeriodStart: new Date(subscription.items.data[0].current_period_start * 1000),
                        }
                    }
                );
            }
            break;
        }
    }

    res.json({ message: "Webhook received" });
});

export default router;