import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import { AppError } from '../middleware/error.middleware';
import { AuthRequest } from '../middleware/auth.middleware';
import emailService from '../services/email.service';
import { getJwtSecret, getJwtRefreshSecret } from '../utils/jwt';

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

const pickAddressFields = (body: any) => ({
  ...(body.label !== undefined && { label: String(body.label).trim() }),
  ...(body.fullName !== undefined && { fullName: String(body.fullName).trim() }),
  ...(body.phone !== undefined && { phone: String(body.phone).trim() }),
  ...(body.line1 !== undefined && { line1: String(body.line1).trim() }),
  ...(body.line2 !== undefined && { line2: String(body.line2).trim() }),
  ...(body.city !== undefined && { city: String(body.city).trim() }),
  ...(body.state !== undefined && { state: String(body.state).trim() }),
  ...(body.pincode !== undefined && { pincode: String(body.pincode).trim() }),
  ...(body.country !== undefined && { country: String(body.country).trim() }),
  ...(body.isDefault !== undefined && { isDefault: Boolean(body.isDefault) }),
});

const signAccess = (id: string, role: string, email: string) =>
  jwt.sign({ id, role, email }, getJwtSecret(), { expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as any });

const signRefresh = (id: string) =>
  jwt.sign({ id }, getJwtRefreshSecret(), { expiresIn: '30d' });

const sendTokens = (res: Response, user: any, statusCode = 200) =>
  res.status(statusCode).json({
    success: true,
    accessToken: signAccess(user._id.toString(), user.role, user.email),
    refreshToken: signRefresh(user._id.toString()),
    user: { id: user._id, name: user.name, email: user.email, role: user.role, isVerified: user.isVerified, avatar: user.avatar },
  });

export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!email || !phone || !password) {
      return next(new AppError('Name, email, phone number, and password are required for registration.', 400));
    }

    const phoneDigits = String(phone).replace(/\D/g, '');
    const cleanPhone = (phoneDigits.length === 12 && phoneDigits.startsWith('91'))
      ? phoneDigits.slice(2)
      : ((phoneDigits.length === 11 && phoneDigits.startsWith('0')) ? phoneDigits.slice(1) : phoneDigits);
    if (cleanPhone.length !== 10) {
      return next(new AppError('Please enter a valid 10-digit phone number.', 400));
    }

    const cleanEmail = String(email).trim().toLowerCase();
    if (await User.findOne({ email: cleanEmail })) return next(new AppError('Email already registered. Please sign in.', 409));

    const otp = generateOtp();
    const user = await User.create({
      name: String(name || 'Valued Customer').trim(),
      email: cleanEmail,
      phone: String(phone).trim(),
      password: String(password),
      isVerified: false,
      otp: { code: otp, expiresAt: new Date(Date.now() + 15 * 60000) }
    });

    await emailService.sendOTP(cleanEmail, user.name, otp);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[AUTH REGISTRATION] OTP for ${cleanEmail} (userId: ${user._id}): ${otp}`);
    }

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please check your email for the 6-digit OTP code.',
      userId: user._id,
    });
  } catch (e) { next(e); }
};

export const verifyOTP = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId, otp } = req.body;
    if (!userId || !otp) return next(new AppError('User ID and OTP code are required.', 400));
    const user = await User.findById(userId);
    if (!user) return next(new AppError('User account not found.', 404));

    if (user.isVerified) {
      return sendTokens(res, user);
    }

    const submittedOtp = String(otp || '').trim();
    if (!user.otp || !user.otp.code) {
      return next(new AppError('No pending OTP found for this account. Please click Resend OTP.', 400));
    }

    if (user.otp.expiresAt && new Date(user.otp.expiresAt).getTime() < Date.now()) {
      return next(new AppError('The OTP code has expired. Please click Resend OTP.', 400));
    }

    if (submittedOtp !== String(user.otp.code).trim()) {
      return next(new AppError('Invalid OTP code. Please enter the exact 6-digit OTP sent to your email.', 400));
    }

    user.isVerified = true;
    user.otp = undefined;
    await user.save({ validateBeforeSave: false });
    sendTokens(res, user);
  } catch (e) { next(e); }
};

export const resendOTP = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req.body;
    if (!userId) return next(new AppError('User ID is required to resend OTP.', 400));
    const user = await User.findById(userId);
    if (!user) return next(new AppError('User not found.', 404));
    if (user.isVerified) {
      return sendTokens(res, user);
    }
    const otp = generateOtp();
    user.otp = { code: otp, expiresAt: new Date(Date.now() + 15 * 60000) };
    await user.save({ validateBeforeSave: false });
    await emailService.sendOTP(user.email, user.name, otp);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[AUTH RESEND OTP] New OTP for ${user.email}: ${otp}`);
    }
    res.json({ success: true, message: 'A new 6-digit OTP has been sent to your email.' });
  } catch (e) { next(e); }
};

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return next(new AppError('Email and password are required.', 400));
    const cleanEmail = String(email).trim().toLowerCase();
    let user = await User.findOne({ email: cleanEmail, isActive: true }).select('+password');

    // Dev-only convenience bootstrap when database has not been seeded yet, gated by bootstrap password
    const bootstrapPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD || 'Admin@12345';
    if (!user && process.env.NODE_ENV !== 'production' && cleanEmail === 'admin@engravialabs.com' && password === bootstrapPassword) {
      const superAdminCount = await User.countDocuments({ role: 'super_admin' });
      if (superAdminCount === 0) {
        const newAdmin = await User.create({
          name: 'Engravia Admin',
          email: 'admin@engravialabs.com',
          phone: '+91 98765 43210',
          password,
          role: 'super_admin',
          isVerified: true,
          isActive: true
        });
        user = (await User.findById(newAdmin._id).select('+password')) as any;
      }
    }

    if (!user || !user.password || !(await user.comparePassword(String(password)))) {
      return next(new AppError('Invalid email or password.', 401));
    }
    if (!user.isVerified) {
      return next(new AppError('Please verify your email address before signing in. Enter the OTP sent to your email.', 403));
    }
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });
    sendTokens(res, user);
  } catch (e) { next(e); }
};

export const refreshToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken: token } = req.body;
    if (!token) return next(new AppError('Refresh token required.', 400));
    const decoded = jwt.verify(String(token), getJwtRefreshSecret()) as { id: string };
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) return next(new AppError('User not found.', 401));
    res.json({ success: true, accessToken: signAccess(user._id.toString(), user.role, user.email) });
  } catch { next(new AppError('Invalid refresh token.', 401)); }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cleanEmail = String(req.body.email || '').trim().toLowerCase();
    if (!cleanEmail) return next(new AppError('Email is required.', 400));
    const user = await User.findOne({ email: cleanEmail });
    if (user) {
      const otp = generateOtp();
      user.otp = { code: otp, expiresAt: new Date(Date.now() + 15 * 60000) };
      await user.save({ validateBeforeSave: false });
      await emailService.sendPasswordResetOTP(user.email, user.name, otp);
    }
    res.json({ success: true, message: 'If that email exists, an OTP was sent.', userId: user?._id });
  } catch (e) { next(e); }
};

export const resetPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId, otp, newPassword } = req.body;
    if (!userId || !otp || !newPassword) {
      return next(new AppError('User ID, OTP, and new password are required.', 400));
    }
    if (String(newPassword).length < 8) {
      return next(new AppError('New password must be at least 8 characters.', 400));
    }
    const user = await User.findById(userId).select('+otp');
    if (!user) return next(new AppError('User not found.', 404));
    if (!user.otp || !user.otp.code || String(user.otp.code).trim() !== String(otp).trim() || new Date(user.otp.expiresAt).getTime() < Date.now()) {
      return next(new AppError('Invalid or expired OTP.', 400));
    }
    user.password = String(newPassword);
    user.otp = undefined;
    await user.save();
    await emailService.sendPasswordChangedNotification(user.email, user.name);
    res.json({ success: true, message: 'Password reset successfully.' });
  } catch (e) { next(e); }
};

export const getMe = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findById(req.user!.id)
      .populate('wishlist', 'name slug images price salePrice rating');
    if (!user) return next(new AppError('User not found.', 404));
    res.json({ success: true, user });
  } catch (e) { next(e); }
};

export const changePassword = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 8) {
      return next(new AppError('Current password and a new password of at least 8 characters are required.', 400));
    }
    const user = await User.findById(req.user!.id).select('+password');
    if (!user || !(await user.comparePassword(String(currentPassword))))
      return next(new AppError('Current password is incorrect.', 401));
    user.password = String(newPassword);
    await user.save();
    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (e) { next(e); }
};

export const updateProfile = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const update: any = {};
    if (req.body.name) update.name = String(req.body.name).trim();
    if (req.body.phone) update.phone = String(req.body.phone).trim();
    if (req.file) update.avatar = (req.file as any).path;
    const user = await User.findByIdAndUpdate(req.user!.id, update, { new: true, runValidators: true });
    if (!user) return next(new AppError('User not found.', 404));
    res.json({ success: true, user });
  } catch (e) { next(e); }
};

export const addAddress = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) return next(new AppError('User not found.', 404));
    const addr = pickAddressFields(req.body);
    if (addr.isDefault) user.addresses.forEach(a => { a.isDefault = false; });
    user.addresses.push(addr as any);
    await user.save();
    res.json({ success: true, addresses: user.addresses });
  } catch (e) { next(e); }
};

export const updateAddress = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) return next(new AppError('User not found.', 404));
    const addr = (user.addresses as any).id(req.params.addressId);
    if (!addr) return next(new AppError('Address not found.', 404));
    const updates = pickAddressFields(req.body);
    if (updates.isDefault) user.addresses.forEach(a => { a.isDefault = false; });
    Object.assign(addr, updates);
    await user.save();
    res.json({ success: true, addresses: user.addresses });
  } catch (e) { next(e); }
};

export const deleteAddress = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) return next(new AppError('User not found.', 404));
    user.addresses = user.addresses.filter(a => a._id!.toString() !== req.params.addressId) as any;
    await user.save();
    res.json({ success: true, addresses: user.addresses });
  } catch (e) { next(e); }
};
