import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { AuthRepository } from '../repositories/authRepository.js';
import { CustomerOtpRepository } from '../repositories/customerOtpRepository.js';
import { AuthService } from '../services/authService.js';
import { getOtpProvider, OtpProvider, SmsLocalOtpProvider } from '../services/otpProvider.js';
import { verifyToken } from '../utils/auth.js';
import { hashOtp, normalizeIndianPhoneNumber } from '../utils/customerOtp.js';

process.env.OTP_HASH_SECRET = 'otp-test-secret';
process.env.JWT_SECRET = 'jwt-test-secret';
process.env.NODE_ENV = 'development';
process.env.OTP_PROVIDER = 'mock';
process.env.OTP_DEV_LOG = 'true';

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

const developmentSendResult = await service.sendCustomerOtp(phoneNumber);
assert.equal(developmentSendResult.devOtp, sentOtp);
assert.match(sentOtp, /^\d{6}$/);
const storedOtp = otpState as OtpState | null;
if (!storedOtp) throw new Error('OTP state was not created');
assert.notEqual(storedOtp.otpHash, sentOtp);
assert.equal(storedOtp.otpHash, hashOtp(normalizedPhone, sentOtp));
await assert.rejects(service.sendCustomerOtp(phoneNumber), /wait before requesting another OTP/);

resetOtp();
process.env.OTP_DEV_LOG = 'false';
const loggingDisabledResult = await service.sendCustomerOtp(phoneNumber);
assert.equal('devOtp' in loggingDisabledResult, false);
process.env.OTP_DEV_LOG = 'true';

resetOtp();
process.env.NODE_ENV = 'test';
const nonDevelopmentResult = await service.sendCustomerOtp(phoneNumber);
assert.equal('devOtp' in nonDevelopmentResult, false);
process.env.NODE_ENV = 'development';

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

const previousSmsLocalEnv = {
  SMSLOCAL_API_KEY: process.env.SMSLOCAL_API_KEY,
  SMSLOCAL_SENDER_ID: process.env.SMSLOCAL_SENDER_ID,
  SMSLOCAL_TEMPLATE_ID: process.env.SMSLOCAL_TEMPLATE_ID,
  SMSLOCAL_ROUTE: process.env.SMSLOCAL_ROUTE,
  SMSLOCAL_ENABLED: process.env.SMSLOCAL_ENABLED,
};
process.env.SMSLOCAL_API_KEY = 'test-api-key';
process.env.SMSLOCAL_SENDER_ID = 'MENTER';
process.env.SMSLOCAL_TEMPLATE_ID = 'test-dlt-template';
process.env.SMSLOCAL_ROUTE = '2';
process.env.SMSLOCAL_ENABLED = 'true';

let disabledSmsLocalFetchCalled = false;
const disabledSmsLocalProvider = new SmsLocalOtpProvider(async () => {
  disabledSmsLocalFetchCalled = true;
  return new Response('{"success":true}', { status: 200 });
});
process.env.SMSLOCAL_ENABLED = 'false';
await assert.rejects(disabledSmsLocalProvider.send('9876543210', '123456'), /disabled pending route confirmation/);
assert.equal(disabledSmsLocalFetchCalled, false);

process.env.SMSLOCAL_ENABLED = 'true';
let smsLocalRequestUrl = '';
let smsLocalRequestInit: RequestInit | undefined;
const smsLocalProvider = new SmsLocalOtpProvider(async (input, init) => {
  smsLocalRequestUrl = String(input);
  smsLocalRequestInit = init;
  return new Response('{"success":true,"status":"SUCCESS","message":"queued"}', {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
await smsLocalProvider.send('9876543210', '123456');
assert.equal(smsLocalRequestUrl.startsWith('https://app.smslocal.in/api/smsapi?'), true);
const smsLocalUrl = new URL(smsLocalRequestUrl);
assert.equal(smsLocalUrl.searchParams.get('key'), 'test-api-key');
assert.equal(smsLocalUrl.searchParams.get('sender'), 'MENTER');
assert.equal(smsLocalUrl.searchParams.get('route'), '2');
assert.equal(smsLocalUrl.searchParams.get('number'), '919876543210');
assert.equal(smsLocalUrl.searchParams.get('templateid'), 'test-dlt-template');
assert.match(smsLocalUrl.searchParams.get('sms') ?? '', /123456/);
assert.equal(smsLocalRequestInit?.method, 'GET');
assert.equal(smsLocalRequestInit?.body, undefined);

const rejectedSmsLocalProvider = new SmsLocalOtpProvider(async () =>
  new Response('{"success":false,"status":"FAILED","error":"invalid template"}', { status: 200 }),
);
await assert.rejects(rejectedSmsLocalProvider.send('9876543210', '123456'), /OTP provider rejected the request/);

if (previousSmsLocalEnv.SMSLOCAL_API_KEY === undefined) delete process.env.SMSLOCAL_API_KEY; else process.env.SMSLOCAL_API_KEY = previousSmsLocalEnv.SMSLOCAL_API_KEY;
if (previousSmsLocalEnv.SMSLOCAL_SENDER_ID === undefined) delete process.env.SMSLOCAL_SENDER_ID; else process.env.SMSLOCAL_SENDER_ID = previousSmsLocalEnv.SMSLOCAL_SENDER_ID;
if (previousSmsLocalEnv.SMSLOCAL_TEMPLATE_ID === undefined) delete process.env.SMSLOCAL_TEMPLATE_ID; else process.env.SMSLOCAL_TEMPLATE_ID = previousSmsLocalEnv.SMSLOCAL_TEMPLATE_ID;
if (previousSmsLocalEnv.SMSLOCAL_ROUTE === undefined) delete process.env.SMSLOCAL_ROUTE; else process.env.SMSLOCAL_ROUTE = previousSmsLocalEnv.SMSLOCAL_ROUTE;
if (previousSmsLocalEnv.SMSLOCAL_ENABLED === undefined) delete process.env.SMSLOCAL_ENABLED; else process.env.SMSLOCAL_ENABLED = previousSmsLocalEnv.SMSLOCAL_ENABLED;

process.env.NODE_ENV = 'production';
process.env.OTP_PROVIDER = 'mock';
process.env.OTP_DEV_LOG = 'true';
assert.throws(() => getOtpProvider(), /Mock OTP provider is not allowed in production/);
resetOtp();
const productionSendResult = await service.sendCustomerOtp('9876543203');
assert.equal('devOtp' in productionSendResult, false);
process.env.NODE_ENV = 'development';
process.env.OTP_PROVIDER = 'smslocal';
process.env.OTP_DEV_LOG = 'true';
process.env.SMSLOCAL_ENABLED = 'false';
let disabledRouteFetchCalled = false;
const disabledRouteProvider = new SmsLocalOtpProvider(async () => {
  disabledRouteFetchCalled = true;
  return new Response('{"success":true}', { status: 200 });
});
await assert.rejects(disabledRouteProvider.send('9876543202', '123456'), /disabled pending route confirmation/);
assert.equal(disabledRouteFetchCalled, false);

console.log('Customer OTP authentication tests passed');
