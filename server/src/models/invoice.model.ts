import mongoose , {Document} from "mongoose";

interface IInvoice extends Document {
    userId: string;
    stripeInvoiceId: string;
    amount: number;
    currency: string;
    hostedUrl: string;
    pdfUrl: string;
    status: string;
    createdAt: Date;
}

const invoiceSchema = new mongoose.Schema<IInvoice>({
    userId: String,
    stripeInvoiceId: String,
    amount: Number,
    currency: String,
    hostedUrl: String,
    pdfUrl: String,
    status: String,
    createdAt: Date,
} , {timestamps : true});

export const Invoice = mongoose.model<IInvoice>("Invoice", invoiceSchema);
