import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { AuthRepository } from '../repositories/authRepository.js';
import { CustomerOtpRepository } from '../repositories/customerOtpRepository.js';
import { OtpProvider } from './otpProvider.js';
import {
  generateOtp,
  hashOtp,
  isValidIndianPhoneNumber,
  normalizeIndianPhoneNumber,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  verifyOtpHash,
} from '../utils/customerOtp.js';
import { buildTokenPayload, signPhoneProofToken, signToken, verifyToken } from '../utils/auth.js';

export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly customerOtpRepository: CustomerOtpRepository,
    private readonly otpProvider: OtpProvider,
  ) {}

  private issueCustomerAuth(customer: {
    _id: Types.ObjectId | string;
    fullName: string;
    email?: string;
  }) {
    const accessToken = signToken(buildTokenPayload(customer._id, 'customer', 'access'), 'access');
    const refreshToken = signToken(buildTokenPayload(customer._id, 'customer', 'refresh'), 'refresh');

    return {
      user: { id: customer._id, fullName: customer.fullName, email: customer.email, role: 'customer' },
      accessToken,
      refreshToken,
    };
  }

  async adminLogin(email: string, password: string) {
    const admin = await this.authRepository.findAdminByEmail(email);
    if (!admin) {
      throw new Error('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, admin.passwordHash);
    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }

    const accessToken = signToken(buildTokenPayload(admin._id, admin.role, 'access'), 'access');
    const refreshToken = signToken(buildTokenPayload(admin._id, admin.role, 'refresh'), 'refresh');

    return {
      user: { id: admin._id, name: admin.name, email: admin.email, role: admin.role },
      accessToken,
      refreshToken,
    };
  }

  async customerRegister(input: { fullName: string; email: string; password: string; phone?: string }) {
    const existingCustomer = await this.authRepository.findCustomerByEmail(input.email);
    if (existingCustomer) {
      throw new Error('Email already registered');
    }

    const phoneNormalized = input.phone ? normalizeIndianPhoneNumber(input.phone) : undefined;
    if (phoneNormalized && !isValidIndianPhoneNumber(phoneNormalized)) {
      throw new Error('Please provide a valid Indian mobile number');
    }
    if (phoneNormalized && await this.authRepository.findCustomerByPhone(phoneNormalized)) {
      throw new Error('Phone number already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const customer = await this.authRepository.createCustomer({
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      phone: input.phone,
      phoneNormalized,
    });

    return this.issueCustomerAuth(customer);
  }

  async customerLogin(email: string, password: string) {
    return this.customerPasswordLogin({ email, password });
  }

  async customerPasswordLogin(input: { phoneNumber?: string; email?: string; password: string }) {
    const customer = input.phoneNumber
      ? await this.authRepository.findCustomerByPhone(input.phoneNumber)
      : await this.authRepository.findCustomerByEmail(input.email ?? '');

    if (!customer) {
      throw new Error('Invalid credentials');
    }
    if (!customer.passwordHash) {
      throw new Error('Password login unavailable. Use OTP or set a password.');
    }

    const isPasswordValid = await bcrypt.compare(input.password, customer.passwordHash);
    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }

    return this.issueCustomerAuth(customer);
  }

  async setCustomerPassword(userId: string, password: string, currentPassword?: string) {
    const customer = await this.authRepository.findCustomerByIdWithPassword(userId);
    if (!customer) {
      throw new Error('Customer not found');
    }

    if (customer.passwordHash) {
      if (!currentPassword) {
        throw new Error('Current password is required');
      }
      const matches = await bcrypt.compare(currentPassword, customer.passwordHash);
      if (!matches) {
        throw new Error('Invalid current password');
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const updated = await this.authRepository.updateCustomer(userId, { passwordHash });
    if (!updated) {
      throw new Error('Unable to update password');
    }
    return { passwordConfigured: true };
  }

  async changeCustomerPassword(userId: string, currentPassword: string, newPassword: string) {
    return this.setCustomerPassword(userId, newPassword, currentPassword);
  }

  async sendCustomerOtp(phoneNumber: string) {
    if (!isValidIndianPhoneNumber(phoneNumber)) {
      throw new Error('Please provide a valid 10-digit Indian mobile number');
    }

    const normalizedPhone = normalizeIndianPhoneNumber(phoneNumber);
    const existingOtp = await this.customerOtpRepository.findByPhone(normalizedPhone);
    if (existingOtp && existingOtp.resendAvailableAt.getTime() > Date.now()) {
      throw new Error('Please wait before requesting another OTP');
    }

    const otp = generateOtp();
    const now = Date.now();
    const otpHash = hashOtp(normalizedPhone, otp);

    await this.customerOtpRepository.upsert(normalizedPhone, {
      otpHash,
      expiresAt: new Date(now + OTP_TTL_MS),
      resendAvailableAt: new Date(now + OTP_RESEND_COOLDOWN_MS),
      attempts: 0,
    });

    try {
      await this.otpProvider.send(normalizedPhone, otp);
    } catch (error) {
      await this.customerOtpRepository.deleteByPhone(normalizedPhone);
      throw error;
    }

    const developmentOtp = process.env.NODE_ENV === 'development'
      && process.env.OTP_PROVIDER === 'mock'
      && process.env.OTP_DEV_LOG === 'true'
      ? otp
      : undefined;

    return {
      resendAfterSeconds: 60,
      ...(developmentOtp ? { devOtp: developmentOtp } : {}),
    };
  }

  async verifyCustomerOtp(phoneNumber: string, otp: string) {
    if (!isValidIndianPhoneNumber(phoneNumber)) {
      throw new Error('Please provide a valid 10-digit Indian mobile number');
    }

    const normalizedPhone = normalizeIndianPhoneNumber(phoneNumber);
    const otpRecord = await this.customerOtpRepository.findByPhone(normalizedPhone);
    if (!otpRecord || otpRecord.expiresAt.getTime() <= Date.now()) {
      await this.customerOtpRepository.deleteByPhone(normalizedPhone);
      throw new Error('OTP expired or invalid');
    }

    if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
      await this.customerOtpRepository.deleteByPhone(normalizedPhone);
      throw new Error('Maximum OTP attempts reached');
    }

    if (!verifyOtpHash(normalizedPhone, otp, otpRecord.otpHash)) {
      const updated = await this.customerOtpRepository.incrementAttempts(normalizedPhone);
      if ((updated?.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
        await this.customerOtpRepository.deleteByPhone(normalizedPhone);
        throw new Error('Maximum OTP attempts reached');
      }
      throw new Error('Invalid OTP');
    }

    await this.customerOtpRepository.deleteByPhone(normalizedPhone);
    const customer = await this.authRepository.findCustomerByPhone(normalizedPhone);

    if (customer?.phoneVerifiedAt) {
      return this.issueCustomerAuth(customer);
    }

    return {
      profileRequired: true,
      phoneProofToken: signPhoneProofToken(normalizedPhone),
    };
  }

  async completeCustomerPhoneAuth(
    phoneProofToken: string,
    input: { fullName?: string; email?: string; password?: string },
  ) {
    let payload;
    try {
      payload = verifyToken(phoneProofToken);
    } catch {
      throw new Error('Invalid phone verification');
    }
    if (payload.type !== 'phone-proof' || !payload.phoneNumber) {
      throw new Error('Invalid phone verification');
    }

    const normalizedPhone = normalizeIndianPhoneNumber(payload.phoneNumber);
    const existingCustomer = await this.authRepository.findCustomerByPhone(normalizedPhone);

    if (existingCustomer) {
      if (!input.email || !input.password) {
        throw new Error('Existing account email and password are required');
      }
      const emailMatches = existingCustomer.email?.toLowerCase() === input.email.trim().toLowerCase();
      const passwordMatches = emailMatches && await bcrypt.compare(input.password, existingCustomer.passwordHash || '');
      if (!passwordMatches) {
        throw new Error('Unable to link existing account');
      }

      const customer = await this.authRepository.updateCustomer(existingCustomer._id.toString(), {
        phone: normalizedPhone,
        phoneNormalized: normalizedPhone,
        phoneVerifiedAt: new Date(),
      });
      if (!customer) throw new Error('Unable to link existing account');
      return this.issueCustomerAuth(customer);
    }

    if (!input.fullName || input.fullName.trim().length < 2) {
      throw new Error('Full name is required');
    }
    if ((input.email && !input.password) || (!input.email && input.password)) {
      throw new Error('Email and password must be provided together');
    }
    if (input.email) {
      const existingEmail = await this.authRepository.findCustomerByEmail(input.email.trim());
      if (existingEmail) throw new Error('Email already registered');
    }

    const passwordHash = input.password ? await bcrypt.hash(input.password, 10) : undefined;
    const customer = await this.authRepository.createCustomer({
      fullName: input.fullName.trim(),
      ...(input.email?.trim() ? { email: input.email.trim().toLowerCase() } : {}),
      ...(passwordHash ? { passwordHash } : {}),
      phone: normalizedPhone,
      phoneNormalized: normalizedPhone,
      phoneVerifiedAt: new Date(),
    });

    return this.issueCustomerAuth(customer);
  }

  async refreshToken(token: string) {
    const payload = verifyToken(token);
    if (payload.type !== 'refresh') {
      throw new Error('Invalid token type');
    }

    const accessToken = signToken({ sub: payload.sub, role: payload.role, type: 'access' }, 'access');
    return { accessToken };
  }

  async getProfile(userId: string, role: string) {
    if (role === 'customer') {
      const customer = await this.authRepository.findCustomerByIdWithPassword(userId);
      if (!customer) return null;
      const { passwordHash, ...safeCustomer } = customer;
      return { ...safeCustomer, hasPassword: Boolean(passwordHash) };
    }

    return this.authRepository.findAdminById(userId);
  }

  async updateProfile(userId: string, role: string, data: Record<string, unknown>) {
    if (role === 'customer') {
      if ('phone' in data || 'phoneNormalized' in data || 'phoneVerifiedAt' in data) {
        throw new Error('Phone changes require OTP verification');
      }

      const update: Record<string, unknown> = { ...data };
      if (Array.isArray(update.addresses)) {
        const addresses = update.addresses as Array<Record<string, unknown>>;
        const normalized = addresses.map((address, index) => ({
          id: String(address.id || `address-${Date.now()}-${index}`),
          label: address.label,
          formattedAddress: address.formattedAddress,
          houseNumber: address.houseNumber,
          street: address.street,
          line1: address.line1,
          line2: address.line2,
          landmark: address.landmark,
          city: address.city,
          state: address.state,
          postalCode: address.postalCode,
          country: address.country,
          latitude: address.latitude,
          longitude: address.longitude,
          isDefault: Boolean(address.isDefault),
        }));

        const addressKey = (address: Record<string, unknown>) => [address.line1, address.line2, address.city, address.state, address.postalCode]
          .map((value) => String(value ?? '').trim().toLowerCase())
          .join('|');
        const uniqueAddresses = normalized.reduce<typeof normalized>((unique, address) => {
          const duplicate = unique.find((candidate) => addressKey(candidate) === addressKey(address));
          if (duplicate) {
            if (address.isDefault) duplicate.isDefault = true;
          } else {
            unique.push(address);
          }
          return unique;
        }, []);
        const preferredDefaultIndex = uniqueAddresses.findIndex((address) => address.isDefault);
        const defaultIndex = preferredDefaultIndex >= 0 ? preferredDefaultIndex : uniqueAddresses.length > 0 ? 0 : -1;
        update.addresses = uniqueAddresses.map((address, index) => ({
          ...address,
          isDefault: index === defaultIndex,
        }));
      }

      if (typeof update.email === 'string' && update.email.trim() === '') {
        delete update.email;
      }

      return this.authRepository.updateCustomer(userId, update);
    }

    return { id: userId, role };
  }
}
