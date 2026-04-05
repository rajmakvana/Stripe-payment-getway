import { connect } from "mongoose";
import stripe from "./stripe";
import Product from "../models/product.model";
import Subscription from "../models/subscription.model";

const connectDB = async () => {
    try {
        await connect("mongodb://localhost:27017/stripe-payment");
        console.log("MongoDB connected");
    } catch (error: any) {
        console.log("MongoDB connection error", error.message);
    }
};

export default connectDB;

export async function initData() {
    const products = await stripe.products.list({
        active: true
    });
    const prices = await stripe.prices.list({
        active: true
    });

    const productWithPrices = products.data.map((product) => {
        const productPrices = prices.data.filter(
            (price) => price.product === product.id
        );

        return {
            stripeProductId: product.id,
            name: product.name,
            description: product.description,
            active: product.active,
            prices: productPrices.map((price) => ({
                stripePriceId: price.id,
                amount: price.unit_amount,
                currency: price.currency,
                interval: price.recurring?.interval,
            }))
        };
    });

    console.log(productWithPrices);

    await Subscription.insertMany(productWithPrices);
}


// export async function initData() {
//     const products = await stripe.products.list({
//         active: true
//     });
//     const prices = await stripe.prices.list({
//         active: true
//     });

//     const productWithPrices = products.data.map((product) => {
//         const productPrices = prices.data.filter(
//             (price) => price.product === product.id
//         );

//         return {
//             id: product.id,
//             name: product.name,
//             description: product.description,
//             priceId: productPrices[0].id,
//             amount: productPrices[0].unit_amount,
//             currency: productPrices[0].currency,
//         };
//     });

//     console.log(productWithPrices);

//     await Product.insertMany(productWithPrices);
// }