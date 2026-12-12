import { createHmac, randomInt, timingSafeEqual } from 'crypto';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export const normalizeIndianPhoneNumber = (phoneNumber: string) => {
  const digits = phoneNumber.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
};

export const isValidIndianPhoneNumber = (phoneNumber: string) => {
  const normalized = normalizeIndianPhoneNumber(phoneNumber);
  return /^[6-9]\d{9}$/.test(normalized);
};

export const generateOtp = () => randomInt(100000, 1000000).toString();

const getOtpHashSecret = () => {
  const secret = process.env.OTP_HASH_SECRET || process.env.JWT_SECRET;
  if (!secret || secret === 'dev-secret') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('OTP_HASH_SECRET must be configured in production');
    }
    return 'development-otp-secret';
  }
  return secret;
};

export const hashOtp = (phoneNumber: string, otp: string) => {
  return createHmac('sha256', getOtpHashSecret()).update(`${phoneNumber}:${otp}`).digest('hex');
};

export const verifyOtpHash = (phoneNumber: string, otp: string, expectedHash: string) => {
  const actual = Buffer.from(hashOtp(phoneNumber, otp), 'utf8');
  const expected = Buffer.from(expectedHash, 'utf8');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
