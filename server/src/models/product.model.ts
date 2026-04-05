import { model, Schema } from "mongoose";


interface IProduct {
  id: string;
  name: string;
  description: string;
  priceId: string;
  amount: number;
  currency: string;
}

const productSchema = new Schema<IProduct>({
   id: String,
   name: String,
   description: String,
   priceId: String,
   amount: Number,
   currency: String,
});

const Product = model<IProduct>("Product", productSchema);
export default Product;