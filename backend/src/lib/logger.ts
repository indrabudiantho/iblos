import pino from 'pino';

/**
 * UU PDP & Security Redaction Rules (.antigravity/rules.md):
 * Strictly redact NIK, encrypted NIK, mother maiden name, phone number,
 * base64 KTP/selfie images, passwords, and JWT tokens from all logs.
 */
export const loggerOptions: pino.LoggerOptions = {
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.nik',
      '*.nik_encrypted',
      '*.nikEncrypted',
      '*.spouseNik',
      '*.spouse_nik',
      '*.mother_maiden_name',
      '*.motherMaidenName',
      '*.phone_number',
      '*.phoneNumber',
      '*.emergencyContactPhone',
      '*.emergency_contact_phone',
      '*.ktpImageBase64',
      '*.selfieImageBase64',
      '*.password',
      '*.passwordHash',
      '*.password_hash',
      '*.accessToken',
      '*.token',
    ],
    censor: '[REDACTED]',
  },
};

export const logger = pino(loggerOptions);
