import express, {Request , Response} from "express";
import { Router } from "express";
import User from "../models/user.model";
import { Invoice } from "../models/invoice.model";

const router = Router();

router.post("/register", async (req : Request, res : Response) => {
    const {name , email , password} = req.body;
    if(!name || !email || !password){
        return res.status(400).json({message : "All fields are required"});
    }
    const user = new User({name , email , password});
    await user.save();
    res.status(201).json({message : "User registered successfully" ,
        userId : user._id.toString()
    });
});

router.post("/login", async (req : Request, res : Response) => {
    const { email } = req.body;
    if(!email){
        return res.status(400).json({message : "Email is required"});
    }
    const user = await User.findOne({ email });
    if (!user) {
        return res.status(404).json({message : "User not found"});
    }
    res.status(200).json({
        message : "Login successful",
        userId : user._id.toString(),
        name: user.name
    });
});


router.get("/invoices/:userId", async (req: Request, res: Response) => {
    try {
        const userId = req.params.userId;

        if (!userId) {
            return res.status(400).json({ message: "User ID is required" });
        }

        const invoices = await Invoice.find({ userId: userId.toString() })
            .sort({ createdAt: -1 });

        res.status(200).json(invoices);
    } catch (error: any) {
        console.error("Error fetching invoices:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});

export default router;