import mongoose from "mongoose";


interface IItem {
  priceId: string;
  quantity: number;
}

interface IOrder {
  items: IItem[];
  stripeSessionId: string;
  paymentIntentId: string;
  amount: number;
  status: string;
}

const itemSchema = new mongoose.Schema<IItem>({
  priceId: { type: String, required: true },
  quantity: { type: Number, required: true },
});

const orderSchema = new mongoose.Schema<IOrder>({

  items: [itemSchema],
  stripeSessionId: { type: String },
  paymentIntentId: { type: String },

  amount: { type: Number },

  status: {
    type: String,
    enum: ["pending", "paid", "failed"],
    default: "pending",
  },
}, { timestamps: true });

const Order = mongoose.model<IOrder>("Order", orderSchema);
export default Order;