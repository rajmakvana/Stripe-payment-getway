import mongoose, { Document } from "mongoose";

interface IUser extends Document{
    name: string;
    email: string;
    password: string;
    stripeCustomerId : string;
    subscription : {
        id : string;
        status : string;
    };
    priceId : string;
    currentPeriodEnd : Date;
    currentPeriodStart : Date;
    cancelAtPeriodEnd : boolean;
}

const userSchema = new mongoose.Schema<IUser>({
    name: { type: String, required: true },
    email: { type: String, required: true },
    password: { type: String, required: true },
    stripeCustomerId : {
        type : String,
    },
    subscription : {
        id : String,
        status : {
            type : String,
            enum : ["active" , "past_due" , "cancelled" , "unpaid" , "incomplete" , "trialing" , "none"],
            default : "none"
        }
    },
    priceId : {
        type : String,
    },
    currentPeriodEnd : {
        type : Date,
    },
    currentPeriodStart : {
        type : Date,
    },
    cancelAtPeriodEnd : {
        type : Boolean,
        default : false
    }

});

const User = mongoose.model<IUser>("User", userSchema);

export default User;