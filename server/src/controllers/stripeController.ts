import { Request, Response } from "express";
import stripe from "../config/stripe";
import Product from "../models/product.model";
import Order from "../models/order.model";
import { getChannel } from "../queue/rabbitQueue";
import { SubscriptionOrder } from "../models/subscriptionOreder";
import Subscription from "../models/subscription.model";
import User from "../models/user.model";
import { formatPreviewResponse } from "../utils/response";

export const getProducts = async (req: Request, res: Response) => {
    try {
        const products = await Product.find();
        res.json({ products });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};

export const getSubscription = async (req: Request, res: Response) => {
    try {
        const subscriptions = await Subscription.find({ active: true });
        res.json({ subscriptions });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};

export const createCheckoutSession = async (req: Request, res: Response) => {
    try {
        const { items } = req.body;

        const line_items = items.map((item: any) => ({
            price: item.priceId,
            quantity: item.quantity,
        }));

        const order = await Order.create({
            items,
            status: "pending",
        });

        const session = await stripe.checkout.sessions.create({
            mode: "payment",
            payment_method_types: ["card"],
            line_items,
            success_url: "http://localhost:5173/success",
            cancel_url: "http://localhost:5173/cancel",
            metadata: {
                orderId: order._id.toString(),
            },
            allow_promotion_codes: true,
        });

        order.stripeSessionId = session.id;
        await order.save();

        res.json({ sessionId: session.id, url: session.url });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};

export const createSubscription = async (req: Request, res: Response) => {
    const { priceId, userId } = req.body;

    const order = await SubscriptionOrder.create({
        userId,
        priceId,
        status: "PROCESSING",
    });

    const user = await User.findById(userId);
    const customer_email = user?.email;


    const channle = getChannel();

    channle.sendToQueue("payment_queue", Buffer.from(JSON.stringify({ orderId: order._id, priceId, customer_email, userId })), { persistent: true });

    return res.status(200).json({
        orderId: order._id,
        message: "Payment link is being generated"
    });
}

export const getUrl = async (req: Request, res: Response) => {
    try {
        const order = await SubscriptionOrder.findById(req.params.id);

        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        return res.json({
            status: order.status,
            paymentUrl: order.paymentUrl
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

export const previewUpgrade = async (req: Request, res: Response) => {
    try {
        const { userId } = req.body;

        const user = await User.findById(userId);

        const subscriptionId = user?.subscription?.id;

        if (!subscriptionId) {
            return res.status(404).json({ message: "Subscription not found" });
        }

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);

        // const subscriptionItemId = subscription.items.data[0].id;

        const upcomingInvoice = await stripe.invoices.createPreview({
            customer: user.stripeCustomerId,
            subscription: subscriptionId
        });

        const formatted = formatPreviewResponse(upcomingInvoice);

        return res.json({
            ...formatted,
            currentPriceId: subscription.items.data[0].price.id
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Preview failed" });
    }
}

export const createPortalSession = async (req: Request, res: Response) => {
    try {
        const { customerId } = req.body;

        const session = await stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: "http://localhost:3000/dashboard",
        });

        res.json({ url: session.url });

    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};

export const createUpgradeCheckoutSession = async (req: Request, res: Response) => {
    try {
        const { userId, newPriceId } = req.body;

        if (!userId || !newPriceId) {
            return res.status(400).json({ error: "userId and newPriceId are required" });
        }

        const user = await User.findById(userId);
        if (!user?.subscription?.id || !user?.stripeCustomerId) {
            return res.status(404).json({ error: "Active subscription not found for user" });
        }

        const subscriptionId = user.subscription.id;
        const customerId = user.stripeCustomerId;

        // Step 1: Retrieve current subscription to get the subscription item ID
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const subscriptionItemId = subscription.items.data[0].id;
        const currentPriceId = subscription.items.data[0].price.id;

        console.log("🔍 Upgrade Preview", { subscriptionId, currentPriceId, newPriceId });

        // Step 2: Preview the upcoming invoice with the new price to calculate proration
        const previewInvoice = await stripe.invoices.createPreview({
            customer: customerId,
            subscription: subscriptionId,
            subscription_details: {
                items: [{ id: subscriptionItemId, price: newPriceId }],
                proration_behavior: "create_prorations",
            },  
        });

        // Step 3: Calculate ONLY the proration difference (upgrade cost - unused credit)
        // IMPORTANT: amount_due is WRONG here — it includes the next full billing cycle too.
        // We must filter only proration lines to get the true diff.

        // Log for debugging
        console.log("📋 Preview invoice lines Full detail:");
        previewInvoice.lines.data.forEach((line) => {
            console.log("line by line", JSON.stringify(line, null, 2));
        });

        // Step 3: Calculate ONLY the proration difference (upgrade cost - unused credit)
        const prorationAmountDue = previewInvoice.lines.data
            .filter((line: any) => {
                // Precise check: is this a proration line?
                const isProration = 
                    line.proration === true || 
                    line.subscription_item_details?.proration === true ||
                    line.parent?.subscription_item_details?.proration === true ||
                    (line.description && (line.description.includes('Unused') || line.description.includes('Remaining')));
                
                return isProration;
            })
            .reduce((sum, line) => sum + line.amount, 0);

        console.log("💰 Proration diff (paise):", prorationAmountDue, "=", prorationAmountDue / 100, previewInvoice.currency?.toUpperCase());


        if (prorationAmountDue <= 0) {
            // Downgrade or no charge — just update subscription directly
            const updatedSub = await stripe.subscriptions.update(subscriptionId, {
                items: [{ id: subscriptionItemId, price: newPriceId }],
                proration_behavior: "create_prorations",
            });

            // ✅ IMMEDIATE SYNC: Update the database since no webhook will fire for payment
            await User.findByIdAndUpdate(userId, {
                $set: {
                    priceId: newPriceId,
                    "subscription.status": "active",
                    currentPeriodStart: new Date(updatedSub.items.data[0].current_period_start * 1000),
                    currentPeriodEnd: new Date(updatedSub.items.data[0].current_period_end * 1000)
                },
            });

            console.log(`⬇️ Subscription downgraded (direct): ${subscriptionId} -> ${newPriceId}`);
            return res.json({ type: "no_payment", message: "Plan updated successfully (no charge)" });
        }

        const currency = previewInvoice.currency ?? "inr";

        // Step 4: Create a Checkout Session in `payment` mode with the exact proration amount
        const session = await stripe.checkout.sessions.create({
            mode: "payment",
            payment_method_types: ["card"],
            customer: customerId,
            line_items: [
                {
                    price_data: {
                        currency,
                        unit_amount: prorationAmountDue,
                        product_data: {
                            name: "Subscription Upgrade",
                            description: `Prorated difference for upgrading your plan. Covers remaining period.`,
                        },
                    },
                    quantity: 1,
                },
            ],
            // 💡 VITAL: Force Stripe to generate an Invoice for this one-time payment so your webhook fires!
            invoice_creation: {
                enabled: true,
            },
            metadata: {
                action: "upgrade",
                userId: userId.toString(),
                newPriceId,
                subscriptionId,
                subscriptionItemId,
            },
            success_url: "http://localhost:5173/success?upgrade=true",
            cancel_url: "http://localhost:5173/cancel",
        });

        return res.json({
            sessionId: session.id,
            url: session.url,
            amountDue: prorationAmountDue / 100,
            currency,
        });

    } catch (err: any) {
        console.error("❌ createUpgradeCheckoutSession error:", err);
        res.status(500).json({ error: err.message });
    }
};

export const advanceTestClock = async (req : Request , res : Response) => {
  try {
    const { userId, days } = req.body;

    if (!userId || !days) {
      return res.status(400).json({
        error: "userId and days are required",
      });
    }

    if (days <= 0) {
      return res.status(400).json({
        error: "Days must be greater than 0",
      });
    }

    const subscription = await SubscriptionOrder.findOne({ userId });
    if (!subscription) {
      return res.status(404).json({ error: "Subscription not found" });
    }

    const testClockId = subscription.testClockId;

    // ⏩ Calculate new time
    const currentTime = Math.floor(Date.now() / 1000);
    const newTime = currentTime + days * 24 * 60 * 60;

    console.log("⏩ Advancing Test Clock:", {
      testClockId,
      days,
      newTime,
    });

    const updatedClock = await stripe.testHelpers.testClocks.advance(
      testClockId,
      {
        frozen_time: newTime,
      }
    );

    console.log("✅ Clock Advanced:", updatedClock.frozen_time);

    return res.json({
      success: true,
      message: `Advanced ${days} days`,
      newTime: updatedClock.frozen_time,
    });

  } catch (err : any) {
    console.error("❌ Advance Clock Error:", err);
    res.status(500).json({ error: err.message });
  }
};