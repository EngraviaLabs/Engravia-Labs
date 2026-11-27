import { Router } from 'express';
import { createRazorpayOrderHandler, verifyRazorpayPayment, handlePaymentFailure, createStripeIntent, stripeWebhook } from '../controllers/payment.controller';
import { protect } from '../middleware/auth.middleware';

const router = Router();
router.post('/razorpay/create', protect, createRazorpayOrderHandler);
router.post('/razorpay/verify', protect, verifyRazorpayPayment);
router.post('/payment-failed', protect, handlePaymentFailure);
router.post('/stripe/create-intent', protect, createStripeIntent);
router.post('/stripe/webhook', stripeWebhook);
export default router;
