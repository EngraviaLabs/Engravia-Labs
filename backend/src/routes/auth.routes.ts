import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { register, verifyOTP, resendOTP, login, refreshToken, forgotPassword, resetPassword, getMe, changePassword, updateProfile, addAddress, updateAddress, deleteAddress } from '../controllers/auth.controller';
import { protect } from '../middleware/auth.middleware';
import { uploadAvatarImage } from '../middleware/upload.middleware';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
});

const router = Router();
router.post('/register', authLimiter, register);
router.post('/verify-otp', authLimiter, verifyOTP);
router.post('/resend-otp', authLimiter, resendOTP);
router.post('/login', authLimiter, login);
router.post('/refresh-token', authLimiter, refreshToken);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/me', protect, getMe);
router.put('/change-password', protect, changePassword);
router.put('/profile', protect, uploadAvatarImage.single('avatar'), updateProfile);
router.post('/addresses', protect, addAddress);
router.put('/addresses/:addressId', protect, updateAddress);
router.delete('/addresses/:addressId', protect, deleteAddress);
export default router;
