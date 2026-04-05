import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import stripeRoutes from "./routes/stripeRoutes";
import stripe from "./config/stripe";
import connectDB, { initData } from "./config/database";
import userRoutes from "./routes/userRoutes";
import { connectRabbitMQ, getChannel } from "./queue/rabbitQueue";
import { startWorker } from "./worker/payment.worker";
import { startWebhookWorker } from "./worker/webhook.worker";



dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

app.post("/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
        event = stripe.webhooks.constructEvent(req.body, sig!, process.env.STRIPE_WEBHOOK_SECRET!);

        const channel = getChannel();
        channel.sendToQueue(
            "webhook_queue",
            Buffer.from(JSON.stringify(event)),
            { persistent: true }
        );
        res.sendStatus(200);

    } catch (error: any) {
        console.log("Webhook error", error.message);
        return res.status(400).json({ error: error.message });
    }
})

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/stripe", stripeRoutes);
app.use("/auth", userRoutes)

connectRabbitMQ();
connectDB();
// initData();

startWorker();
startWebhookWorker();

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
