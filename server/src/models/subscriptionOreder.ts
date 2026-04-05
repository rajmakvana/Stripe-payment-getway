import mongoose from "mongoose";

interface ISubscriptionOrder {
    userId: string,
    priceId: string,
    status: string,
    paymentUrl?: string,
    stripeSessionId: string,
    testClockId: string,
}

const subscriptionOrderSchema = new mongoose.Schema({
    userId: String,
    priceId: String,
    status: {
        type: String,
        enum: ["PENDING", "PROCESSING", "URL_CREATED", "FAILED"],
        default: "PENDING"
    },
    paymentUrl: String,
    stripeSessionId: String,
    testClockId: String,
} , {timestamps : true});

export const SubscriptionOrder = mongoose.model<ISubscriptionOrder>("SubscriptionOrder", subscriptionOrderSchema);

