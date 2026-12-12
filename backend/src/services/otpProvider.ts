export interface OtpProvider {
  send(phoneNumber: string, otp: string): Promise<void>;
}

class DevelopmentOtpProvider implements OtpProvider {
  async send(phoneNumber: string, otp: string): Promise<void> {
    if (process.env.OTP_DEV_LOG !== 'false') {
      console.log(`[OTP DEV] ${phoneNumber}: ${otp}`);
    }
  }
}

class WebhookOtpProvider implements OtpProvider {
  async send(phoneNumber: string, otp: string): Promise<void> {
    const url = process.env.OTP_WEBHOOK_URL;
    if (!url) {
      throw new Error('OTP_WEBHOOK_URL is not configured');
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.OTP_WEBHOOK_SECRET) {
      headers.Authorization = `Bearer ${process.env.OTP_WEBHOOK_SECRET}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ phoneNumber, otp }),
    });

    if (!response.ok) {
      throw new Error('OTP provider request failed');
    }
  }
}

export const getOtpProvider = (): OtpProvider => {
  const provider = process.env.OTP_PROVIDER || (process.env.NODE_ENV === 'production' ? 'webhook' : 'mock');
  if (provider === 'webhook') return new WebhookOtpProvider();
  if (provider === 'mock') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Mock OTP provider is not allowed in production');
    }
    return new DevelopmentOtpProvider();
  }
  throw new Error('Unsupported OTP provider');
};
