import mongoose from "mongoose";

const priceSchema = new mongoose.Schema({
  stripePriceId: { type: String, required: true, unique: true },
  amount: Number,  
  currency: { type: String, default: 'usd' },
  interval: { type: String, enum: ['month', 'year' , 'week'] },
});

const SubscriptionSchema = new mongoose.Schema({
  stripeProductId: { type: String, required: true, unique: true },
  name: String,
  description: String,
  active: { type: Boolean, default: true },
  prices: [priceSchema] 
}); 

const Subscription = mongoose.model("Subscription", SubscriptionSchema);
export default Subscription;  