import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Save,
  UserCog,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  fetchSettings,
  updateAccountPassword,
  updateAccountSettings,
  updateFacilitySettings,
} from '../../services/transfersSettingsService';
import type { NotificationPreferences } from '../../types/transfersSettings';

const DEFAULT_PREFS: NotificationPreferences = {
  lowStockAlerts: true,
  expiryAlerts: true,
  transferUpdates: true,
  procurementReminders: true,
  aiRecommendations: true,
};

export const FacilitySettingsPage: React.FC = () => {
  const { token, refreshSession } = useFacilitySession();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Facility state
  const [facilityName, setFacilityName] = useState('');
  const [facilityType, setFacilityType] = useState('Hospital');
  const [addressLine, setAddressLine] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [savingFacility, setSavingFacility] = useState(false);

  // Account + preferences state
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('facility_manager');
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [savingAccount, setSavingAccount] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const loadSettings = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchSettings(token);
    if (!res.ok || !res.data) {
      setError(res.message || 'Unable to load facility settings.');
      setIsLoading(false);
      return;
    }

    const { facility, account, notificationPreferences } = res.data;
    setFacilityName(facility.facilityName || '');
    setFacilityType(facility.facilityType || 'Hospital');
    setAddressLine(facility.addressLine || '');
    setPinCode(facility.pinCode || '');
    setCity(facility.city || '');
    setStateName(facility.state || '');
    setContactPhone(facility.contactPhone || '');
    setContactEmail(facility.contactEmail || '');

    setFullName(account.fullName || '');
    setPhoneNumber(account.phoneNumber || '');
    setEmail(account.email || '');
    setRole(account.role || 'facility_manager');
    setPrefs(notificationPreferences || DEFAULT_PREFS);

    setIsLoading(false);
  }, [token]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingFacility(true);
    setError(null);
    setStatusMsg(null);

    const res = await updateFacilitySettings(token, {
      contactPhone: contactPhone.trim() || undefined,
      contactEmail: contactEmail.trim() || undefined,
    });

    setSavingFacility(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    await refreshSession();
    setStatusMsg(res.message);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingAccount(true);
    setError(null);
    setStatusMsg(null);

    const res = await updateAccountSettings(token, {
      fullName: fullName.trim(),
      phoneNumber: phoneNumber.trim(),
      notificationPreferences: prefs,
    });

    setSavingAccount(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    await refreshSession();
    setStatusMsg(res.message);
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setStatusMsg(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    const res = await updateAccountPassword(token, {
      currentPassword,
      newPassword,
    });
    setSavingPassword(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setStatusMsg(res.message);
  };

  const togglePref = (key: keyof NotificationPreferences) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Facility Settings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Update your facility details, alert preferences, and password.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSettings()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          Reload
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading facility and account settings...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Facility Profile */}
          <form
            onSubmit={handleSaveFacility}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-teal-600" />
                <h2 className="text-base font-bold text-slate-900">Facility Details</h2>
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                Only phone &amp; email can be edited
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Facility Name</label>
                <input
                  type="text"
                  disabled
                  value={facilityName}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Facility Type</label>
                <input
                  type="text"
                  disabled
                  value={facilityType}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">PIN Code</label>
                <input
                  type="text"
                  disabled
                  value={pinCode}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>

              {addressLine && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Address</label>
                  <input
                    type="text"
                    disabled
                    value={addressLine}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">City</label>
                <input
                  type="text"
                  disabled
                  value={city}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">State</label>
                <input
                  type="text"
                  disabled
                  value={stateName}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Contact Phone</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Contact Email</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="pharmacy@facility.org"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingFacility}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {savingFacility ? 'Saving...' : 'Save Contact Details'}
              </button>
            </div>
          </form>

          {/* Manager Account & Notification Preferences */}
          <div className="space-y-6">
            <form
              onSubmit={handleSaveAccount}
              className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <UserCog className="h-5 w-5 text-teal-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Account &amp; Notification Preferences
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="text"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email</label>
                  <input
                    type="text"
                    disabled
                    value={email}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Role</label>
                  <input
                    type="text"
                    disabled
                    value={role.replace(/_/g, ' ')}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm capitalize text-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-slate-700">Which Alerts You Receive</p>
                {(
                  [
                    ['lowStockAlerts', 'Low stock and out-of-stock alerts'],
                    ['expiryAlerts', 'Expiring and expired medicine warnings'],
                    ['transferUpdates', 'Medicine transfer approvals and deliveries'],
                    ['procurementReminders', 'Order and restock reminders'],
                    ['aiRecommendations', 'Smart stock and transfer suggestions'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      onChange={() => togglePref(key)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                  </label>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingAccount ? 'Saving...' : 'Save Account & Preferences'}
                </button>
              </div>
            </form>

            {/* Change Password */}
            <form
              onSubmit={handleSavePassword}
              className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <KeyRound className="h-5 w-5 text-teal-600" />
                <h2 className="text-base font-bold text-slate-900">Change Password</h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4 text-teal-600" />
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
