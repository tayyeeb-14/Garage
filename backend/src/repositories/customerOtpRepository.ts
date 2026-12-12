import { CustomerOtp } from '../models/CustomerOtp.js';

export class CustomerOtpRepository {
  async findByPhone(phoneNumber: string) {
    return CustomerOtp.findOne({ phoneNumber }).lean();
  }

  async upsert(phoneNumber: string, data: {
    otpHash: string;
    expiresAt: Date;
    resendAvailableAt: Date;
    attempts: number;
  }) {
    return CustomerOtp.findOneAndUpdate(
      { phoneNumber },
      { $set: data },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();
  }

  async incrementAttempts(phoneNumber: string) {
    return CustomerOtp.findOneAndUpdate(
      { phoneNumber },
      { $inc: { attempts: 1 } },
      { new: true },
    ).lean();
  }

  async deleteByPhone(phoneNumber: string) {
    await CustomerOtp.deleteOne({ phoneNumber });
  }
}
