import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  User,
  Mail,
  Phone,
  Lock,
  Building2,
  MapPin,
  Search,
  LocateFixed,
  Loader2,
  Check,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AuthSplitLayout } from '../components/AuthSplitLayout';
import { LegalModal, type LegalDocType } from '../components/LegalModal';
import { useFacilitySession } from '../context/FacilitySessionContext';
import { registerFacilityManager, type FacilityType } from '../services/authService';
import {
  isLocationLookupConfigured,
  lookupByPinCode,
  reverseGeocodeLocation,
  searchFacilityLocations,
  type LocationSuggestion,
  type PinScope,
} from '../services/locationService';
import {
  evaluatePassword,
  validateEmail,
  validatePhone,
  validatePinCode,
  validateRequiredText,
} from '../utils/validation';

const FACILITY_TYPES: FacilityType[] = [
  'Hospital',
  'Clinic',
  'Primary Healthcare Centre',
  'Other',
];

interface FormErrors {
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  password?: string;
  confirmPassword?: string;
  facilityName?: string;
  facilityType?: string;
  pinCode?: string;
  city?: string;
  state?: string;
  acceptedTerms?: string;
}

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const { setSession } = useFacilitySession();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [facilityName, setFacilityName] = useState('');
  const [facilityType, setFacilityType] = useState<FacilityType>('Hospital');
  const [pinCode, setPinCode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [pinScope, setPinScope] = useState<PinScope | null>(null);

  const [locationQuery, setLocationQuery] = useState('');
  const [locationResults, setLocationResults] = useState<LocationSuggestion[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [isLookingUpPin, setIsLookingUpPin] = useState(false);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [pinLookupNote, setPinLookupNote] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const locationEnabled = isLocationLookupConfigured();

  const locationContainerRef = useRef<HTMLDivElement>(null);
  const skipNextSearchRef = useRef(false);
  const pinScopeRef = useRef<PinScope | null>(null);
  pinScopeRef.current = pinScope;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        locationContainerRef.current &&
        !locationContainerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!locationEnabled) return;

    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const trimmed = locationQuery.trim();
    if (trimmed.length < 3) {
      setLocationResults([]);
      setIsDropdownOpen(false);
      setLocationError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingLocation(true);
      setLocationError(null);
      try {
        const results = await searchFacilityLocations(
          trimmed,
          pinScopeRef.current,
          controller.signal,
        );
        setLocationResults(results);
        setIsDropdownOpen(results.length > 0);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setLocationError('Unable to fetch location suggestions right now.');
          setLocationResults([]);
          setIsDropdownOpen(false);
        }
      } finally {
        setIsSearchingLocation(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [locationQuery, locationEnabled]);

  const applySuggestion = (suggestion: LocationSuggestion, updateSearchText = true) => {
    if (suggestion.pinCode) {
      setPinCode(suggestion.pinCode);
      clearError('pinCode');
      setPinScope({
        pinCode: suggestion.pinCode,
        latitude: suggestion.latitude,
        longitude: suggestion.longitude,
      });
    }
    if (suggestion.city) {
      setCity(suggestion.city);
      clearError('city');
    }
    if (suggestion.state) {
      setStateName(suggestion.state);
      clearError('state');
    }
    setLatitude(suggestion.latitude);
    setLongitude(suggestion.longitude);
    setPinLookupNote(null);
    setLocationError(null);
    setLocationResults([]);
    setIsDropdownOpen(false);
    if (updateSearchText) {
      skipNextSearchRef.current = true;
      setLocationQuery(suggestion.formatted);
    }
  };

  const handleSelectLocation = (suggestion: LocationSuggestion) => {
    applySuggestion(suggestion, true);
  };

  const handleDetectLocation = () => {
    setLocationError(null);
    setPinLookupNote(null);

    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }

    setIsDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude: lat, longitude: lon } = position.coords;
        try {
          const detected = await reverseGeocodeLocation(lat, lon);
          if (detected) {
            applySuggestion(detected, true);
          } else {
            setLatitude(lat);
            setLongitude(lon);
            setLocationError(
              'Coordinates detected, but address lookup returned no match. Enter PIN or search manually.',
            );
          }
        } catch {
          setLatitude(lat);
          setLongitude(lon);
          setLocationError(
            'Coordinates detected, but could not resolve address details right now.',
          );
        } finally {
          setIsDetectingLocation(false);
        }
      },
      (err) => {
        setIsDetectingLocation(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Please enter PIN code or search manually.');
        } else {
          setLocationError('Unable to detect your current location. Please search manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handlePinCodeChange = async (rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '').slice(0, 6);
    setPinCode(digitsOnly);
    clearError('pinCode');
    setPinLookupNote(null);

    if (!/^[1-9]\d{5}$/.test(digitsOnly)) {
      setPinScope(null);
      return;
    }

    if (!locationEnabled) return;

    setIsLookingUpPin(true);
    setLocationError(null);
    try {
      const match = await lookupByPinCode(digitsOnly);
      if (match) {
        if (match.city) {
          setCity(match.city);
          clearError('city');
        }
        if (match.state) {
          setStateName(match.state);
          clearError('state');
        }
        setLatitude(match.latitude);
        setLongitude(match.longitude);
        setPinScope({
          pinCode: digitsOnly,
          latitude: match.latitude,
          longitude: match.longitude,
        });
      } else {
        setPinScope(null);
        setPinLookupNote(
          'PIN code not found automatically — use "Search Facility / Area" or "Detect Location" below.',
        );
      }
    } catch {
      setPinScope(null);
      setPinLookupNote(
        'Could not look up PIN code — use "Search Facility / Area" or enter City and State manually.',
      );
    } finally {
      setIsLookingUpPin(false);
    }
  };

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  const passwordCheck = evaluatePassword(password);

  const clearError = (field: keyof FormErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validateAll = (): boolean => {
    const nextErrors: FormErrors = {};

    const nameErr = validateRequiredText(fullName, 'Full name', 2);
    if (nameErr) nextErrors.fullName = nameErr;

    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;

    const phoneErr = validatePhone(phoneNumber);
    if (phoneErr) nextErrors.phoneNumber = phoneErr;

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (!passwordCheck.isValid) {
      nextErrors.password = 'Password does not meet all security requirements.';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Confirm password is required.';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    const facilityErr = validateRequiredText(facilityName, 'Facility name', 2);
    if (facilityErr) nextErrors.facilityName = facilityErr;

    if (!FACILITY_TYPES.includes(facilityType)) {
      nextErrors.facilityType = 'Select a valid facility type.';
    }

    const pinErr = validatePinCode(pinCode);
    if (pinErr) nextErrors.pinCode = pinErr;

    const cityErr = validateRequiredText(city, 'City', 2);
    if (cityErr) nextErrors.city = cityErr;

    const stateErr = validateRequiredText(stateName, 'State', 2);
    if (stateErr) nextErrors.state = stateErr;

    if (!acceptedTerms) {
      nextErrors.acceptedTerms = 'You must accept the Terms and Conditions to register.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!validateAll()) return;

    setIsSubmitting(true);
    const result = await registerFacilityManager({
      fullName,
      email,
      phoneNumber,
      password,
      facilityName,
      facilityType,
      pinCode,
      city,
      state: stateName,
      latitude,
      longitude,
      acceptedTerms,
    });
    setIsSubmitting(false);

    if (result.ok || result.code === 'BACKEND_NOT_CONFIGURED') {
      if (result.ok && result.token) {
        setSession({
          token: result.token,
          user: result.user ?? {
            fullName: fullName.trim(),
            email: email.trim(),
            phoneNumber: phoneNumber.trim(),
            role: 'facility_manager',
          },
          facility: result.facility ?? {
            name: facilityName.trim(),
            type: facilityType,
            city: city.trim(),
            state: stateName.trim(),
            pinCode: pinCode.trim(),
            latitude,
            longitude,
          },
        });
      }

      navigate('/onboarding/stock', {
        state: {
          facilityName: facilityName.trim(),
          city: city.trim(),
          stateName: stateName.trim(),
          pinCode: pinCode.trim(),
          previewMode: !result.ok,
        },
      });
      return;
    }

    setStatusMessage({
      type: 'error',
      text: result.message,
    });
  };

  return (
    <>
      <AuthSplitLayout
        asideBadge="Facility Onboarding"
        asideTitle="Connect Your Healthcare Facility to MEDBRIDGE."
        asideDescription="Register as an authorized Facility Manager to prepare your hospital, clinic, or primary healthcare centre for proactive supply-chain intelligence."
      >
        <div>
          <h1 className="text-3xl font-medium text-[#0A1628] sm:text-[2.15rem]">
            Facility Manager Sign Up
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Create an account for your healthcare facility.
          </p>

          {/* Controlled Admin Notice */}
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
            <span>
              Public registration is for <strong className="text-[#0A1628]">Facility Managers only</strong>.
              Administrator accounts are created through a controlled internal process.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-6" noValidate>
            {/* Personal Details */}
            <fieldset className="space-y-4">
              <legend className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                Personal Details
              </legend>

              <div>
                <label htmlFor="full-name" className="block text-sm font-medium text-[#0A1628]">
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="full-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearError('fullName');
                    }}
                    placeholder="Dr. Ananya Sharma"
                    className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                      errors.fullName
                        ? 'border-red-400 focus:ring-red-200'
                        : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                    }`}
                  />
                </div>
                {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="signup-email" className="block text-sm font-medium text-[#0A1628]">
                    Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearError('email');
                      }}
                      placeholder="manager@hospital.org"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.email
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                  </div>
                  {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
                </div>

                <div>
                  <label htmlFor="phone-number" className="block text-sm font-medium text-[#0A1628]">
                    Phone Number
                  </label>
                  <div className="relative mt-1.5">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="phone-number"
                      type="tel"
                      autoComplete="tel"
                      value={phoneNumber}
                      onChange={(e) => {
                        setPhoneNumber(e.target.value);
                        clearError('phoneNumber');
                      }}
                      placeholder="10-digit phone number"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.phoneNumber
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                  </div>
                  {errors.phoneNumber && (
                    <p className="mt-1 text-xs text-red-600">{errors.phoneNumber}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-sm font-medium text-[#0A1628]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearError('password');
                      }}
                      placeholder="Create a strong password"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.password
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-xs text-red-600">{errors.password}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-sm font-medium text-[#0A1628]"
                  >
                    Confirm Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearError('confirmPassword');
                      }}
                      placeholder="Re-enter password"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.confirmPassword
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs text-red-600">{errors.confirmPassword}</p>
                  )}
                </div>
              </div>

              {/* Password Strength Checklist */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                <p className="text-[11px] font-semibold text-slate-600">Password requirements</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3">
                  {[
                    { ok: passwordCheck.checks.minLength, label: '8+ characters' },
                    { ok: passwordCheck.checks.hasUppercase, label: 'Uppercase letter' },
                    { ok: passwordCheck.checks.hasLowercase, label: 'Lowercase letter' },
                    { ok: passwordCheck.checks.hasNumber, label: 'Number' },
                    { ok: passwordCheck.checks.hasSpecial, label: 'Special character' },
                  ].map((rule) => (
                    <div
                      key={rule.label}
                      className={`flex items-center gap-1.5 ${
                        rule.ok ? 'font-medium text-[#0F766E]' : 'text-slate-500'
                      }`}
                    >
                      <Check
                        className={`h-3.5 w-3.5 shrink-0 ${
                          rule.ok ? 'text-[#0F766E]' : 'text-slate-300'
                        }`}
                      />
                      <span>{rule.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </fieldset>

            {/* Facility Details */}
            <fieldset className="space-y-4 border-t border-slate-100 pt-5">
              <legend className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                Facility Details
              </legend>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="facility-name"
                    className="block text-sm font-medium text-[#0A1628]"
                  >
                    Facility Name
                  </label>
                  <div className="relative mt-1.5">
                    <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="facility-name"
                      type="text"
                      value={facilityName}
                      onChange={(e) => {
                        setFacilityName(e.target.value);
                        clearError('facilityName');
                      }}
                      placeholder="City General Hospital"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.facilityName
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                  </div>
                  {errors.facilityName && (
                    <p className="mt-1 text-xs text-red-600">{errors.facilityName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="facility-type"
                    className="block text-sm font-medium text-[#0A1628]"
                  >
                    Facility Type
                  </label>
                  <select
                    id="facility-type"
                    value={facilityType}
                    onChange={(e) => {
                      setFacilityType(e.target.value as FacilityType);
                      clearError('facilityType');
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
                  >
                    {FACILITY_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  {errors.facilityType && (
                    <p className="mt-1 text-xs text-red-600">{errors.facilityType}</p>
                  )}
                </div>
              </div>

              {/* Step 1: PIN Code first -> auto-fills City & State */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="pin-code" className="block text-sm font-medium text-[#0A1628]">
                    PIN Code
                  </label>
                  <div className="relative mt-1.5">
                    <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="pin-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) => handlePinCodeChange(e.target.value)}
                      placeholder="6-digit PIN"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-9 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.pinCode
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                    {isLookingUpPin && (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F766E]" />
                    )}
                  </div>
                  {errors.pinCode && (
                    <p className="mt-1 text-xs text-red-600">{errors.pinCode}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="city" className="block text-sm font-medium text-[#0A1628]">
                    City
                  </label>
                  <div className="relative mt-1.5">
                    <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="city"
                      type="text"
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        clearError('city');
                      }}
                      placeholder="Auto-filled from PIN"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.city
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                  </div>
                  {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city}</p>}
                </div>

                <div>
                  <label htmlFor="state" className="block text-sm font-medium text-[#0A1628]">
                    State
                  </label>
                  <div className="relative mt-1.5">
                    <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="state"
                      type="text"
                      value={stateName}
                      onChange={(e) => {
                        setStateName(e.target.value);
                        clearError('state');
                      }}
                      placeholder="Auto-filled from PIN"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        errors.state
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                  </div>
                  {errors.state && <p className="mt-1 text-xs text-red-600">{errors.state}</p>}
                </div>
              </div>

              {pinLookupNote && (
                <p className="text-xs text-amber-700">{pinLookupNote}</p>
              )}

              {/* Step 2: Always-active Search Facility / Area + Detect Location */}
              {locationEnabled && (
                <div className="relative" ref={locationContainerRef}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="location-search"
                      className="block text-sm font-medium text-[#0A1628]"
                    >
                      Search Facility / Area{' '}
                      <span className="font-normal text-slate-500">
                        {pinScope
                          ? `(prioritizing near PIN ${pinScope.pinCode})`
                          : '(India-wide — auto-fills PIN, City & State)'}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={handleDetectLocation}
                      disabled={isDetectingLocation}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] disabled:opacity-60"
                    >
                      {isDetectingLocation ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5" />
                      )}
                      {isDetectingLocation ? 'Detecting...' : 'Detect Location'}
                    </button>
                  </div>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="location-search"
                      type="text"
                      value={locationQuery}
                      onFocus={() => {
                        if (locationResults.length > 0) setIsDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        skipNextSearchRef.current = false;
                        setLocationQuery(e.target.value);
                      }}
                      placeholder={
                        pinScope
                          ? `Search hospital, street, or area near ${pinScope.pinCode}...`
                          : 'Search hospital name, street, or locality in India...'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-[#0A1628] placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
                    />
                    {isSearchingLocation ? (
                      <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F766E]" />
                    ) : locationQuery ? (
                      <button
                        type="button"
                        onClick={() => {
                          skipNextSearchRef.current = true;
                          setLocationQuery('');
                          setLocationResults([]);
                          setIsDropdownOpen(false);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 transition-colors hover:text-slate-700"
                        aria-label="Clear location search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>

                  {locationError && (
                    <p className="mt-1 text-xs text-amber-700">{locationError}</p>
                  )}

                  {isDropdownOpen && locationResults.length > 0 && (
                    <ul
                      className="absolute z-20 mt-1.5 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                      role="listbox"
                      aria-label="Facility location suggestions"
                    >
                      {locationResults.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectLocation(item)}
                            className="flex w-full items-start gap-2.5 px-3.5 py-2 text-left text-xs text-[#0A1628] transition-colors hover:bg-[#ECFDF5]"
                          >
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                            <span>{item.formatted}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {latitude !== null && longitude !== null && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0F766E]">
                      <Check className="h-3.5 w-3.5" />
                      Coordinates captured ({latitude.toFixed(4)}, {longitude.toFixed(4)})
                    </p>
                  )}
                </div>
              )}
            </fieldset>

            {/* Terms and Conditions */}
            <div>
              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => {
                    setAcceptedTerms(e.target.checked);
                    clearError('acceptedTerms');
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                />
                <span>
                  I confirm that I am an authorized facility representative and agree to the{' '}
                  <button
                    type="button"
                    onClick={() => setLegalDoc('terms')}
                    className="font-semibold text-[#0F766E] underline underline-offset-2 hover:text-[#115E59]"
                  >
                    Terms and Conditions
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => setLegalDoc('privacy')}
                    className="font-semibold text-[#0F766E] underline underline-offset-2 hover:text-[#115E59]"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
              {errors.acceptedTerms && (
                <p className="mt-1 text-xs text-red-600">{errors.acceptedTerms}</p>
              )}
            </div>

            {statusMessage && (
              <div
                role="status"
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                  statusMessage.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#115E59]'
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#115E59] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {isSubmitting ? 'Submitting Registration...' : 'Create Facility Manager Account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-[#0F766E] transition-colors hover:text-[#115E59]"
            >
              Login
            </Link>
          </p>
        </div>
      </AuthSplitLayout>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  );
};
