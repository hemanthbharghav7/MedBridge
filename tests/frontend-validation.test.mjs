import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePassword,
  validateEmail,
  validatePhone,
  validatePinCode,
  validateRequiredText,
} from '../src/utils/validation.ts';

test('validateEmail accepts valid emails and rejects malformed ones', () => {
  assert.equal(validateEmail('manager@hospital.org'), null);
  assert.ok(validateEmail('') !== null);
  assert.ok(validateEmail('not-an-email') !== null);
});

test('evaluatePassword enforces length, casing, digit, and special character rules', () => {
  assert.equal(evaluatePassword('').isValid, false);
  assert.equal(evaluatePassword('weak').isValid, false);
  const strong = evaluatePassword('StrongPass@123');
  assert.equal(strong.isValid, true);
  assert.equal(strong.checks.minLength, true);
  assert.equal(strong.checks.hasSpecial, true);
});

test('validatePhone, validatePinCode, and validateRequiredText validate formats cleanly', () => {
  assert.equal(validatePhone('9876543210'), null);
  assert.ok(validatePhone('123') !== null);
  assert.equal(validatePinCode('560072'), null);
  assert.ok(validatePinCode('5600') !== null);
  assert.equal(validateRequiredText('GM HOSPITAL', 'Facility name'), null);
  assert.ok(validateRequiredText('A', 'Facility name') !== null);
});
