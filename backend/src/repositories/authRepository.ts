import { Admin } from '../models/Admin.js';
import { Customer } from '../models/Customer.js';
import { normalizeIndianPhoneNumber } from '../utils/customerOtp.js';

export class AuthRepository {
  async findAdminByEmail(email: string) {
    return Admin.findOne({ email }).lean();
  }

  async findCustomerByEmail(email: string) {
    return Customer.findOne({ email }).lean();
  }

  async findCustomerByPhone(phoneNumber: string) {
    const normalized = normalizeIndianPhoneNumber(phoneNumber);
    const normalizedMatch = await Customer.findOne({ phoneNormalized: normalized }).lean();
    if (normalizedMatch) return normalizedMatch;

    const customers = await Customer.find({ phone: { $exists: true, $nin: ['', null] } }).lean();
    return customers.find((customer) => normalizeIndianPhoneNumber(customer.phone ?? '') === normalized) ?? null;
  }

  async findAdminById(id: string) {
    return Admin.findById(id).select('-passwordHash').lean();
  }

  async createAdmin(data: { name: string; email: string; passwordHash: string; role?: string }) {
    return Admin.create(data);
  }

  async createCustomer(data: {
    fullName: string;
    email?: string;
    passwordHash?: string;
    phone?: string;
    phoneNormalized?: string;
    phoneVerifiedAt?: Date;
  }) {
    const customerData: Record<string, unknown> = { fullName: data.fullName };
    if (data.email) customerData.email = data.email;
    if (data.passwordHash) customerData.passwordHash = data.passwordHash;
    if (data.phone) customerData.phone = data.phone;
    if (data.phoneNormalized) customerData.phoneNormalized = data.phoneNormalized;
    if (data.phoneVerifiedAt) customerData.phoneVerifiedAt = data.phoneVerifiedAt;
    return Customer.create(customerData);
  }

  async updateCustomer(id: string, data: Record<string, unknown>) {
    return Customer.findByIdAndUpdate(id, data, { new: true }).lean();
  }

  async findCustomerById(id: string) {
    return Customer.findById(id).select('-passwordHash').lean();
  }

  async findCustomerByIdWithPassword(id: string) {
    return Customer.findById(id).lean();
  }
}
