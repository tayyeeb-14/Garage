import { z } from 'zod';
import { isValidIndianPhoneNumber, normalizeIndianPhoneNumber } from '../utils/customerOtp.js';

export const adminLoginSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const customerRegisterSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().min(7, 'Phone must be at least 7 characters').optional(),
});

const indianPhoneSchema = z.string()
  .transform(normalizeIndianPhoneNumber)
  .refine(isValidIndianPhoneNumber, 'Please provide a valid 10-digit Indian mobile number');

export const customerLoginSchema = z.object({
  phoneNumber: indianPhoneSchema.optional(),
  email: z.string().email('Please provide a valid email address').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
}).refine((value) => Boolean(value.phoneNumber || value.email), 'Mobile number or email is required');

export const customerSendOtpSchema = z.object({
  phoneNumber: indianPhoneSchema,
});

export const customerVerifyOtpSchema = z.object({
  phoneNumber: indianPhoneSchema,
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit number'),
});

export const customerCompleteOtpSchema = z.object({
  phoneProofToken: z.string().min(1, 'Phone verification is required'),
  fullName: z.string().min(2, 'Name must be at least 2 characters').optional(),
  email: z.string().email('Please provide a valid email address').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

const savedAddressSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1).max(50).optional(),
  line1: z.string().min(3).max(250),
  line2: z.string().max(250).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  isDefault: z.boolean().optional(),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters').optional(),
  email: z.string().email('Please provide a valid email address').optional().or(z.literal('')),
  address: z.string().max(250, 'Address cannot exceed 250 characters').optional(),
  addresses: z.array(savedAddressSchema).max(10).optional(),
});

export const setPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters'),
  currentPassword: z.string().min(6).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});
