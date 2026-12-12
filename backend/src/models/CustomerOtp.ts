import mongoose, { Document, Schema } from 'mongoose';

export interface ICustomerOtp extends Document {
  phoneNumber: string;
  otpHash: string;
  expiresAt: Date;
  resendAvailableAt: Date;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
}

const customerOtpSchema = new Schema<ICustomerOtp>(
  {
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
    resendAvailableAt: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 5,
    },
  },
  { timestamps: true },
);

export const CustomerOtp = mongoose.model<ICustomerOtp>('CustomerOtp', customerOtpSchema);
