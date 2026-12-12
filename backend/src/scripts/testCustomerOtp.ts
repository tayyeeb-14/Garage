import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { AuthRepository } from '../repositories/authRepository.js';
import { CustomerOtpRepository } from '../repositories/customerOtpRepository.js';
import { AuthService } from '../services/authService.js';
import { OtpProvider } from '../services/otpProvider.js';
import { verifyToken } from '../utils/auth.js';
import { hashOtp, normalizeIndianPhoneNumber } from '../utils/customerOtp.js';

process.env.OTP_HASH_SECRET = 'otp-test-secret';
process.env.JWT_SECRET = 'jwt-test-secret';

const phoneNumber = '9876543210';
const normalizedPhone = normalizeIndianPhoneNumber(phoneNumber);

interface OtpState {
  phoneNumber: string;
  otpHash: string;
  expiresAt: Date;
  resendAvailableAt: Date;
  attempts: number;
}

let otpState: OtpState | null = null;

const otpRepository = {
  findByPhone: async () => otpState,
  upsert: async (_phone: string, data: Omit<OtpState, 'phoneNumber'>) => {
    otpState = { phoneNumber: normalizedPhone, ...data };
    return otpState;
  },
  incrementAttempts: async () => {
    if (otpState) otpState.attempts += 1;
    return otpState;
  },
  deleteByPhone: async () => {
    otpState = null;
  },
} as unknown as CustomerOtpRepository;

let sentOtp = '';
const otpProvider: OtpProvider = {
  send: async (_phone, otp) => {
    sentOtp = otp;
  },
};

interface CustomerFixture {
  _id: string;
  fullName: string;
  email?: string;
  passwordHash?: string;
  phone?: string;
  phoneNormalized?: string;
  phoneVerifiedAt?: Date;
}

let customer: CustomerFixture | null = null;

const authRepository = {
  findCustomerByEmail: async (email: string) => customer?.email?.toLowerCase() === email.toLowerCase() ? customer : null,
  findCustomerByPhone: async () => customer,
  findCustomerByIdWithPassword: async () => customer,
  createCustomer: async (data: Omit<CustomerFixture, '_id'>) => {
    customer = { _id: 'created-customer', ...data };
    return customer;
  },
  updateCustomer: async (_id: string, data: Record<string, unknown>) => {
    customer = { ...customer!, ...data } as typeof customer;
    return customer;
  },
} as unknown as AuthRepository;

const service = new AuthService(authRepository, otpRepository, otpProvider);

const resetOtp = () => {
  otpState = null;
};

assert.equal(normalizeIndianPhoneNumber('+91-98765-43210'), normalizedPhone);

await service.sendCustomerOtp(phoneNumber);
assert.match(sentOtp, /^\d{6}$/);
const storedOtp = otpState as OtpState | null;
if (!storedOtp) throw new Error('OTP state was not created');
assert.notEqual(storedOtp.otpHash, sentOtp);
assert.equal(storedOtp.otpHash, hashOtp(normalizedPhone, sentOtp));
await assert.rejects(service.sendCustomerOtp(phoneNumber), /wait before requesting another OTP/);

resetOtp();
await service.sendCustomerOtp(phoneNumber);
const expiredOtp = otpState as OtpState | null;
if (!expiredOtp) throw new Error('OTP state was not created');
expiredOtp.expiresAt = new Date(Date.now() - 1);
await assert.rejects(service.verifyCustomerOtp(phoneNumber, sentOtp), /OTP expired or invalid/);

resetOtp();
await service.sendCustomerOtp(phoneNumber);
for (let attempt = 0; attempt < 4; attempt += 1) {
  await assert.rejects(service.verifyCustomerOtp(phoneNumber, '000000'), /Invalid OTP/);
}
await assert.rejects(service.verifyCustomerOtp(phoneNumber, '000000'), /Maximum OTP attempts reached/);

customer = {
  _id: 'existing-customer',
  fullName: 'Existing Customer',
  email: 'existing@example.com',
  passwordHash: await bcrypt.hash('password123', 10),
  phone: phoneNumber,
  phoneNormalized: normalizedPhone,
  phoneVerifiedAt: new Date(),
};
await service.sendCustomerOtp(phoneNumber);
const authenticated = await service.verifyCustomerOtp(phoneNumber, sentOtp);
if ('profileRequired' in authenticated) throw new Error('Verified customer unexpectedly required profile completion');
assert.ok(authenticated.accessToken);
assert.ok(authenticated.refreshToken);
assert.equal(verifyToken(authenticated.accessToken).role, 'customer');
assert.equal(verifyToken(authenticated.refreshToken).type, 'refresh');

const passwordAuthenticated = await service.customerPasswordLogin({ phoneNumber, password: 'password123' });
assert.ok(passwordAuthenticated.accessToken);
await assert.rejects(service.customerPasswordLogin({ phoneNumber, password: 'wrong-password' }), /Invalid credentials/);

await service.changeCustomerPassword('existing-customer', 'password123', 'new-password-123');
await assert.rejects(service.customerPasswordLogin({ phoneNumber, password: 'password123' }), /Invalid credentials/);
const changedPasswordAuthenticated = await service.customerPasswordLogin({ phoneNumber, password: 'new-password-123' });
assert.ok(changedPasswordAuthenticated.accessToken);

customer = null;
await service.sendCustomerOtp(phoneNumber);
const profileStep = await service.verifyCustomerOtp(phoneNumber, sentOtp);
if (!('profileRequired' in profileStep)) throw new Error('New customer did not receive profile completion');
assert.equal(profileStep.profileRequired, true);
assert.ok(profileStep.phoneProofToken);
const created = await service.completeCustomerPhoneAuth(profileStep.phoneProofToken, {
  fullName: 'New Customer',
});
assert.ok(created.accessToken);
const createdCustomer = customer as CustomerFixture | null;
if (!createdCustomer) throw new Error('Created customer was not stored');
assert.equal(createdCustomer.phoneVerifiedAt instanceof Date, true);
assert.equal(createdCustomer.phoneNormalized, normalizedPhone);

customer = {
  _id: 'link-customer',
  fullName: 'Linked Customer',
  email: 'linked@example.com',
  passwordHash: await bcrypt.hash('password123', 10),
  phone: phoneNumber,
};
await service.sendCustomerOtp(phoneNumber);
const linkStep = await service.verifyCustomerOtp(phoneNumber, sentOtp);
if (!('phoneProofToken' in linkStep)) throw new Error('Existing customer did not receive account-link proof');
const linked = await service.completeCustomerPhoneAuth(linkStep.phoneProofToken, {
  email: 'linked@example.com',
  password: 'password123',
});
assert.ok(linked.accessToken);
const linkedCustomer = customer as CustomerFixture | null;
if (!linkedCustomer) throw new Error('Linked customer was not stored');
assert.equal(linkedCustomer.phoneVerifiedAt instanceof Date, true);

customer = {
  _id: 'duplicate-customer',
  fullName: 'Duplicate Customer',
  email: 'duplicate@example.com',
  phone: phoneNumber,
  phoneNormalized: normalizedPhone,
};
await assert.rejects(
  service.customerRegister({
    fullName: 'Another Customer',
    email: 'another@example.com',
    password: 'password123',
    phone: phoneNumber,
  }),
  /Phone number already registered/,
);

console.log('Customer OTP authentication tests passed');
