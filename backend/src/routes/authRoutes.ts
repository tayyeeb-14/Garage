import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { AuthController } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { AuthRepository } from '../repositories/authRepository.js';
import { CustomerOtpRepository } from '../repositories/customerOtpRepository.js';
import { AuthService } from '../services/authService.js';
import { getOtpProvider } from '../services/otpProvider.js';
import { normalizeIndianPhoneNumber } from '../utils/customerOtp.js';
import { sendError } from '../utils/response.js';

const router = Router();
const authRepository = new AuthRepository();
const customerOtpRepository = new CustomerOtpRepository();
const authService = new AuthService(authRepository, customerOtpRepository, getOtpProvider());
const authController = new AuthController(authService);

const otpIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip || 'unknown-ip',
  handler: (_req, res) => sendError(res, 'Too many OTP requests. Please try again later.', 429),
});

const passwordIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip || 'unknown-ip',
  handler: (_req, res) => sendError(res, 'Too many password attempts. Please try again later.', 429),
});

const otpPhoneLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => normalizeIndianPhoneNumber(String(req.body?.phoneNumber ?? 'unknown-phone')),
  handler: (_req, res) => sendError(res, 'Too many OTP requests for this number. Please try again later.', 429),
});

router.post('/admin/login', authController.adminLogin);
router.post('/customer/register', authController.customerRegister);
router.post('/customer/login', passwordIpLimiter, authController.customerLogin);
router.post('/customer/password/set', protect(['customer']), authController.setCustomerPassword);
router.post('/customer/password/change', protect(['customer']), authController.changeCustomerPassword);
router.post('/customer/send-otp', otpIpLimiter, otpPhoneLimiter, authController.sendCustomerOtp);
router.post('/customer/verify-otp', authController.verifyCustomerOtp);
router.post('/customer/complete-phone-auth', authController.completeCustomerOtp);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);
router.get('/profile', protect(['admin', 'customer']), authController.getProfile);
router.put('/profile', protect(['admin', 'customer']), authController.updateProfile);

export default router;
