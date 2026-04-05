import { Router } from "express";
import { createCheckoutSession, getProducts, getSubscription, createSubscription, getUrl, createPortalSession, previewUpgrade, createUpgradeCheckoutSession, advanceTestClock } from "../controllers/stripeController";

const router = Router();

router.get("/products", getProducts);
router.post("/create-checkout-session", createCheckoutSession);
router.post("/create-subscription", createSubscription);
router.get("/subscription", getSubscription);
router.get("/order/:id", getUrl);
router.post("/create-portal-session", createPortalSession);
router.post("/preview-upgrade", previewUpgrade);

router.post("/upgrade-subscription", createUpgradeCheckoutSession);
router.post("/advance-clock", advanceTestClock);

export default router;
