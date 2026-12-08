export interface PasswordCheckResult {
  isValid: boolean;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(trimmed)) return 'Enter a valid email address.';
  return null;
}

export function validatePhone(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) return 'Phone number is required.';
  const digitsOnly = trimmed.replace(/[\s\-()+]/g, '');
  if (!/^\d{7,15}$/.test(digitsOnly)) {
    return 'Enter a valid phone number (7 to 15 digits).';
  }
  return null;
}

export function evaluatePassword(password: string): PasswordCheckResult {
  const checks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  return {
    isValid: Object.values(checks).every(Boolean),
    checks,
  };
}

export function validateRequiredText(value: string, label: string, minLength = 2): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < minLength) return `${label} must be at least ${minLength} characters.`;
  return null;
}

export function validatePinCode(pinCode: string): string | null {
  const trimmed = pinCode.trim();
  if (!trimmed) return 'PIN code is required.';
  if (!/^[1-9]\d{5}$/.test(trimmed)) {
    return 'Enter a valid 6-digit Indian PIN code.';
  }
  return null;
}
