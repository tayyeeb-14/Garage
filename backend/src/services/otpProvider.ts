export interface OtpProvider {
  send(phoneNumber: string, otp: string): Promise<void>;
}

class DevelopmentOtpProvider implements OtpProvider {
  async send(phoneNumber: string, otp: string): Promise<void> {
    if (process.env.NODE_ENV === 'development' && process.env.OTP_DEV_LOG === 'true') {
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

export class SmsLocalOtpProvider implements OtpProvider {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async send(phoneNumber: string, otp: string): Promise<void> {
    const enabled = process.env.SMSLOCAL_ENABLED?.trim().toLowerCase() === 'true';
    const apiKey = process.env.SMSLOCAL_API_KEY?.trim();
    const senderId = process.env.SMSLOCAL_SENDER_ID?.trim();
    const templateId = process.env.SMSLOCAL_TEMPLATE_ID?.trim();
    const route = process.env.SMSLOCAL_ROUTE?.trim();

    if (!enabled) throw new Error('SMSLocal sending is disabled pending route confirmation');
    if (!apiKey) throw new Error('SMSLOCAL_API_KEY is not configured');
    if (!senderId) throw new Error('SMSLOCAL_SENDER_ID is not configured');
    if (!templateId) throw new Error('SMSLOCAL_TEMPLATE_ID is not configured');
    if (!route) throw new Error('SMSLOCAL_ROUTE is not confirmed');

    const normalizedPhone = phoneNumber.replace(/\D/g, '').replace(/^91/, '').replace(/^0/, '');
    if (!/^\d{10}$/.test(normalizedPhone)) {
      throw new Error('Invalid Indian mobile number');
    }

    const message = `Your M Enterprises OTP is ${otp}. It expires in 5 minutes. Do not share this OTP.`;
    const params = new URLSearchParams({
      key: apiKey,
      sender: senderId,
      number: `91${normalizedPhone}`,
      route,
      sms: message,
      templateid: templateId,
    });

    let response: Response;
    try {
      response = await this.fetchImpl(`https://app.smslocal.in/api/smsapi?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json,text/plain,*/*' },
      });
    } catch {
      throw new Error('OTP provider request failed');
    }

    const responseText = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error('OTP provider request failed');
    }

    if (!isSmsLocalAcceptedResponse(responseText)) {
      throw new Error('OTP provider rejected the request');
    }
  }
}

const isSmsLocalAcceptedResponse = (responseText: string): boolean => {
  const text = responseText.trim();
  if (!text) return false;

  try {
    const payload = JSON.parse(text) as Record<string, unknown>;
    const values = [
      payload.success,
      payload.status,
      payload.statusCode,
      payload.status_code,
      payload.code,
      payload.errorCode,
      payload.error_code,
      payload.responseCode,
    ];

    if (values.some((value) => value === true)) return true;

    const normalizedValues = values
      .filter((value) => value !== undefined && value !== null)
      .map((value) => String(value).trim().toLowerCase());

    if (normalizedValues.some((value) => ['success', 'successfully', 'submitted', 'accepted', 'queued', 'ok', '0', '200'].includes(value))) {
      return true;
    }

    const nested = payload.data;
    if (typeof nested === 'object' && nested !== null) {
      return isSmsLocalAcceptedResponse(JSON.stringify(nested));
    }
  } catch {
    const normalizedText = text.toLowerCase();
    if (/^success(?:fully)?\b|^sms\s+sent\b|^sent\s+successfully\b|^submitted\b|^accepted\b|^queued\b/.test(normalizedText)) return true;
    if (/^(?:status|errorcode|code)[=: ]*0(?:\b|$)/.test(normalizedText)) return true;
  }

  return false;
};

export const getOtpProvider = (): OtpProvider => {
  const provider = process.env.OTP_PROVIDER || (process.env.NODE_ENV === 'production' ? 'webhook' : 'mock');
  if (provider === 'smslocal') return new SmsLocalOtpProvider();
  if (provider === 'webhook') return new WebhookOtpProvider();
  if (provider === 'mock') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Mock OTP provider is not allowed in production');
    }
    return new DevelopmentOtpProvider();
  }
  throw new Error('Unsupported OTP provider');
};
