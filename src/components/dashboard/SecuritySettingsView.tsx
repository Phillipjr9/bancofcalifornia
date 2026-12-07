import { useEffect, useState } from "react";
import { formatCurrency } from "../../data/dashboardData";
import {
  MIN_PASSWORD_LENGTH,
  findCustomerRecord,
  hasHiddenWhitespace,
  normalizePassword,
  resolveActiveCustomer,
  resolveSessionLocationLabel,
  writeStoredSession,
} from "../../lib/activeCustomer";
import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "../../lib/dbSync";
import {
  addLinkedExternalAccount,
  EXTERNAL_ACCOUNTS_KEY,
  getLinkedExternalAccounts,
  removeLinkedExternalAccount,
  type LinkedExternalAccount,
} from "../../lib/externalAccounts";
import type { ActionModalKind } from "./TransferModal";
import { updateTransferPinForActiveCustomer } from "../../lib/transferPin";
import { CheckCircleIcon, LockKeyIcon, ShieldIcon } from "../icons";
import { BellRingIcon, LandmarkIcon, SettingsGearIcon } from "./DashboardIcons";

type CustomerRecord = {
  id?: string;
  name?: string;
  email?: string;
  username?: string;
  password?: string;
  phone?: string;
  city?: string;
};

const SECURITY_SETTINGS_KEY = "boc-demo-security-v1";

function findMatchedCustomer(active: { id?: string; name?: string; email?: string }): CustomerRecord | null {
  const list = getCachedStateValue<CustomerRecord[]>("banc-admin:customers-v2", []);
  if (!Array.isArray(list) || list.length === 0) return null;
  const lowerEmail = active.email?.toLowerCase();
  const lowerName = active.name?.toLowerCase();
  return (
    list.find(
      (c) =>
        (active.id && c.id === active.id) ||
        (lowerEmail && c.email?.toLowerCase() === lowerEmail) ||
        (lowerName && c.name?.toLowerCase() === lowerName),
    ) ?? null
  );
}

export function SecuritySettingsView({
  onOpenModal,
}: {
  onOpenModal?: (modal: ActionModalKind) => void;
}) {
  const [activeCustomer, setActiveCustomer] = useState(() => {
    const resolved = resolveActiveCustomer();
    return {
      id: resolved.id,
      name: resolved.name || "Account Holder",
      email: resolved.email || "",
    };
  });

  const initialMatched = findMatchedCustomer(activeCustomer);
  const [profileName, setProfileName] = useState(initialMatched?.name || activeCustomer.name || "");
  const [profileEmail, setProfileEmail] = useState(initialMatched?.email || activeCustomer.email || "");
  const [profileUsername, setProfileUsername] = useState(
    initialMatched?.username || initialMatched?.email || activeCustomer.email || "",
  );
  const [profilePhone, setProfilePhone] = useState(initialMatched?.phone || "");
  const [profileCity, setProfileCity] = useState(initialMatched?.city || "");
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmNextPassword, setConfirmNextPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);

  const stored = getCachedStateValue<Record<string, boolean | number>>(SECURITY_SETTINGS_KEY, {});
  const [passkeyEnabled, setPasskeyEnabled] = useState(stored.passkeyEnabled !== false);
  const [hardwareToken, setHardwareToken] = useState(stored.hardwareToken !== false);
  const [wireDualControl, setWireDualControl] = useState(stored.wireDualControl !== false);
  const [wireThreshold, setWireThreshold] = useState(
    typeof stored.wireThreshold === "number" ? stored.wireThreshold : 10000,
  );
  const [largeDebitAlert, setLargeDebitAlert] = useState(stored.largeDebitAlert !== false);
  const [posPayAlert, setPosPayAlert] = useState(stored.posPayAlert !== false);
  const [saved, setSaved] = useState(false);
  const [currentTransferPin, setCurrentTransferPin] = useState("");
  const [nextTransferPin, setNextTransferPin] = useState("");
  const [confirmTransferPin, setConfirmTransferPin] = useState("");
  const [transferPinError, setTransferPinError] = useState("");
  const [transferPinSaved, setTransferPinSaved] = useState(false);
  const [linkedExternalAccounts, setLinkedExternalAccounts] = useState<LinkedExternalAccount[]>(() =>
    getLinkedExternalAccounts(),
  );
  const [externalBankName, setExternalBankName] = useState("");
  const [externalHolderName, setExternalHolderName] = useState("");
  const [externalRoutingNumber, setExternalRoutingNumber] = useState("");
  const [externalAccountNumber, setExternalAccountNumber] = useState("");
  const [externalConfirmAccountNumber, setExternalConfirmAccountNumber] = useState("");
  const [externalAccountType, setExternalAccountType] = useState<"Checking" | "Savings">("Checking");
  const [externalNickname, setExternalNickname] = useState("");
  const [externalLinkError, setExternalLinkError] = useState("");
  const [externalLinkSaved, setExternalLinkSaved] = useState(false);

  useEffect(() => {
    const refreshAll = () => {
      setLinkedExternalAccounts(getLinkedExternalAccounts());
      const resolved = resolveActiveCustomer();
      const nextActive = {
        id: resolved.id,
        name: resolved.name || "Account Holder",
        email: resolved.email || "",
      };
      setActiveCustomer(nextActive);
      const matched = findMatchedCustomer(nextActive);
      if (!profileDirty) {
        setProfileName(matched?.name || nextActive.name || "");
        setProfileEmail(matched?.email || nextActive.email || "");
        setProfileUsername(matched?.username || matched?.email || nextActive.email || "");
        setProfilePhone(matched?.phone || "");
        setProfileCity(matched?.city || "");
      }
      const nextSec = getCachedStateValue<Record<string, boolean | number>>(SECURITY_SETTINGS_KEY, {});
      if (Object.keys(nextSec).length > 0) {
        setPasskeyEnabled(nextSec.passkeyEnabled !== false);
        setHardwareToken(nextSec.hardwareToken !== false);
        setWireDualControl(nextSec.wireDualControl !== false);
        setWireThreshold(typeof nextSec.wireThreshold === "number" ? nextSec.wireThreshold : 10000);
        setLargeDebitAlert(nextSec.largeDebitAlert !== false);
        setPosPayAlert(nextSec.posPayAlert !== false);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === EXTERNAL_ACCOUNTS_KEY ||
        event.key === SECURITY_SETTINGS_KEY ||
        event.key === "banc-admin:customers-v2" ||
        event.key === "boc-active-customer"
      ) {
        refreshAll();
      }
    };
    window.addEventListener("boc-external-accounts-updated", refreshAll);
    window.addEventListener("boc-db-hydrated", refreshAll);
    window.addEventListener("boc-profile-updated", refreshAll);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("boc-external-accounts-updated", refreshAll);
      window.removeEventListener("boc-db-hydrated", refreshAll);
      window.removeEventListener("boc-profile-updated", refreshAll);
      window.removeEventListener("storage", onStorage);
    };
  }, [profileDirty]);

  const changePassword = () => {
    setPasswordError("");
    setPasswordSaved(false);

    const current = normalizePassword(currentPassword);
    const next = normalizePassword(nextPassword);
    const confirm = normalizePassword(confirmNextPassword);

    if (!current) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (next.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (hasHiddenWhitespace(nextPassword)) {
      setPasswordError("Your new password cannot start or end with a space.");
      return;
    }
    if (next !== confirm) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }
    if (next === current) {
      setPasswordError("Choose a password you have not used for this profile.");
      return;
    }

    const list = getCachedStateValue<CustomerRecord[]>("banc-admin:customers-v2", []);
    const resolved = resolveActiveCustomer();
    const { record, ambiguous } = findCustomerRecord(
      Array.isArray(list) ? list : [],
      activeCustomer.id || activeCustomer.email || resolved.email || resolved.name || "",
      { preferUsable: false },
    );
    if (!record) {
      setPasswordError("We could not find your online banking profile. Contact Client Services.");
      return;
    }
    if (ambiguous && !activeCustomer.id) {
      setPasswordError(
        "More than one profile matches this session. Sign out, sign in with your User ID, and try again.",
      );
      return;
    }
    if (normalizePassword(record.password ?? "") !== current) {
      setPasswordError("Current password is incorrect.");
      return;
    }

    const targetId = record.id ?? activeCustomer.id;
    const updated = list.map((c) =>
      (targetId ? c.id === targetId : c === record) ? { ...c, password: next } : c,
    );
    setCachedStateValue("banc-admin:customers-v2", updated);
    syncKeyToDatabase("banc-admin:customers-v2", updated);
    window.dispatchEvent(new Event("boc-profile-updated"));
    setCurrentPassword("");
    setNextPassword("");
    setConfirmNextPassword("");
    setPasswordSaved(true);
    setTimeout(() => setPasswordSaved(false), 2400);
  };

  const saveProfile = () => {
    const nextName = profileName.trim();
    const nextEmail = profileEmail.trim();
    const nextUser = profileUsername.trim();
    const nextPhone = profilePhone.trim();
    const nextCity = profileCity.trim();

    if (!nextName) {
      setProfileError("Name is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      setProfileError("Enter a valid email address.");
      return;
    }

    setProfileError("");

    try {
      const list = getCachedStateValue<CustomerRecord[]>("banc-admin:customers-v2", []);
      if (Array.isArray(list) && list.length > 0) {
        // Emails and usernames are sign-in identifiers, so they must stay unique —
        // otherwise one profile can shadow the other's password at sign-in.
        const clash = list.find(
          (c) =>
            c.id !== activeCustomer.id &&
            ((c.email && nextEmail && c.email.trim().toLowerCase() === nextEmail.toLowerCase()) ||
              (c.username && nextUser && c.username.trim().toLowerCase() === nextUser.toLowerCase())),
        );
        if (clash) {
          setProfileError("Another profile already uses that email or username.");
          return;
        }
        const lowerPrevEmail = activeCustomer.email?.toLowerCase();
        const lowerPrevName = activeCustomer.name?.toLowerCase();
        const updated = list.map((c) => {
          const isTarget =
            (activeCustomer.id && c.id === activeCustomer.id) ||
            (lowerPrevEmail && c.email?.toLowerCase() === lowerPrevEmail) ||
            (lowerPrevName && c.name?.toLowerCase() === lowerPrevName);
          if (!isTarget) return c;
          return {
            ...c,
            name: nextName,
            email: nextEmail,
            username: nextUser || nextEmail,
            phone: nextPhone || c.phone || "Not provided",
            city: nextCity || c.city || "Not provided",
          };
        });
        setCachedStateValue("banc-admin:customers-v2", updated);
        syncKeyToDatabase("banc-admin:customers-v2", updated);
      }
      // Written only after validation passes, so a rejected duplicate email never leaks
      // into the stored session (which is what sign-in reads next).
      writeStoredSession({
        id: activeCustomer.id,
        name: nextName,
        email: nextEmail,
        username: nextUser || nextEmail,
      });
      setActiveCustomer({ id: activeCustomer.id, name: nextName, email: nextEmail });
      setProfileDirty(false);
    } catch {
      setProfileError("Could not save profile details on this device.");
      return;
    }

    window.dispatchEvent(new Event("boc-profile-updated"));
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2400);
  };

  const save = () => {
    const nextPrefs = {
      passkeyEnabled,
      hardwareToken,
      wireDualControl,
      wireThreshold,
      largeDebitAlert,
      posPayAlert,
    };
    setCachedStateValue(SECURITY_SETTINGS_KEY, nextPrefs);
    syncKeyToDatabase(SECURITY_SETTINGS_KEY, nextPrefs);
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  };

  const changeTransferPin = () => {
    setTransferPinError("");
    setTransferPinSaved(false);

    if (!currentTransferPin.trim()) {
      setTransferPinError("Enter your current transfer PIN.");
      return;
    }
    if (!/^\d{4}$/.test(nextTransferPin.trim())) {
      setTransferPinError("New transfer PIN must be exactly 4 digits.");
      return;
    }
    if (nextTransferPin !== confirmTransferPin) {
      setTransferPinError("New transfer PIN and confirmation do not match.");
      return;
    }

    const result = updateTransferPinForActiveCustomer(currentTransferPin, nextTransferPin);
    if (!result.ok) {
      setTransferPinError(result.error || "Unable to update transfer PIN.");
      return;
    }

    setCurrentTransferPin("");
    setNextTransferPin("");
    setConfirmTransferPin("");
    setTransferPinSaved(true);
    setTimeout(() => setTransferPinSaved(false), 2400);
  };

  const linkExternalAccount = () => {
    setExternalLinkError("");
    setExternalLinkSaved(false);

    const result = addLinkedExternalAccount({
      bank: externalBankName,
      accountHolder: externalHolderName,
      routingNumber: externalRoutingNumber,
      accountNumber: externalAccountNumber,
      confirmAccountNumber: externalConfirmAccountNumber,
      accountType: externalAccountType,
      nickname: externalNickname,
    });
    if (!result.ok) {
      setExternalLinkError(result.error);
      return;
    }
    if (result.accounts.length === 0) {
      // Saved, but the link could not be attached to this profile — tell the customer
      // instead of showing a success banner for an account that will not appear.
      setExternalLinkError(
        "We saved the account but could not attach it to your profile. Sign out and sign back in, then link the account again.",
      );
      return;
    }

    setLinkedExternalAccounts(result.accounts);
    syncKeyToDatabase(EXTERNAL_ACCOUNTS_KEY, result.accounts);
    window.dispatchEvent(new Event("boc-external-accounts-updated"));
    setExternalBankName("");
    setExternalHolderName("");
    setExternalRoutingNumber("");
    setExternalAccountNumber("");
    setExternalConfirmAccountNumber("");
    setExternalAccountType("Checking");
    setExternalNickname("");
    setExternalLinkSaved(true);
    setTimeout(() => setExternalLinkSaved(false), 2400);
  };

  const unlinkExternalAccount = (accountId: string) => {
    const updated = removeLinkedExternalAccount(accountId);
    setLinkedExternalAccounts(updated);
    syncKeyToDatabase(EXTERNAL_ACCOUNTS_KEY, updated);
    window.dispatchEvent(new Event("boc-external-accounts-updated"));
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="boc-pop relative overflow-hidden rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)] sm:p-8">
        <div
          className="absolute inset-x-0 top-0 h-1"
          style={{ background: "linear-gradient(90deg, #007db6 0%, #30bced 100%)" }}
        />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#007db6]">
              Unified Profile & Security Center
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#12242f] sm:text-3xl">
              Security, Alerts & Linked Accounts
            </h1>
            <p className="mt-1 text-xs text-[#5b6770]">
              Applies across your {profileName || "Banc of California"} profile and eligible accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={save}
            className="inline-flex items-center gap-2 rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
          >
            {saved ? (
              <>
                <CheckCircleIcon className="h-4 w-4" /> Preferences Saved
              </>
            ) : (
              <>
                <SettingsGearIcon className="h-4 w-4" /> Save Preferences
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Authentication & Treasury Controls */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Profile Information
                </p>
                <h2 className="mt-0.5 font-display text-lg font-extrabold text-[#011a29]">
                  Personal Details
                </h2>
              </div>
              <ShieldIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6770]">
                Full Name
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => {
                    setProfileDirty(true);
                    setProfileName(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/15"
                />
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6770]">
                Email
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => {
                    setProfileDirty(true);
                    setProfileEmail(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/15"
                />
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6770]">
                Username
                <input
                  type="text"
                  value={profileUsername}
                  onChange={(e) => {
                    setProfileDirty(true);
                    setProfileUsername(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/15"
                />
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6770]">
                Phone
                <input
                  type="text"
                  value={profilePhone}
                  onChange={(e) => {
                    setProfileDirty(true);
                    setProfilePhone(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/15"
                />
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6770] sm:col-span-2">
                City
                <input
                  type="text"
                  value={profileCity}
                  onChange={(e) => {
                    setProfileDirty(true);
                    setProfileCity(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/15"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11.5px]">
                {profileError ? (
                  <span className="font-semibold text-[#b3261e]">{profileError}</span>
                ) : profileSaved ? (
                  <span className="font-semibold text-[#16794a]">Profile updated successfully.</span>
                ) : (
                  <span className="text-[#5b6770]">Update your personal details used in profile and sign-in context.</span>
                )}
              </div>
              <button
                type="button"
                onClick={saveProfile}
                className="inline-flex items-center gap-2 rounded-full bg-[#007db6] px-4 py-2 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                {profileSaved ? <CheckCircleIcon className="h-4 w-4" /> : <ShieldIcon className="h-4 w-4" />}
                {profileSaved ? "Profile Saved" : "Save Profile"}
              </button>
            </div>

            <div className="mt-5 rounded-md border border-[#e2e7ec] bg-[#f8fafc] p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                Sign-In Password
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#5b6770]">
                Choose a password of at least {MIN_PASSWORD_LENGTH} characters. It takes effect immediately
                for online banking and mobile sign-in.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  aria-label="Current password"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={nextPassword}
                  onChange={(e) => setNextPassword(e.target.value)}
                  placeholder="New password"
                  aria-label="New password"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmNextPassword}
                  onChange={(e) => setConfirmNextPassword(e.target.value)}
                  placeholder="Confirm new password"
                  aria-label="Confirm new password"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11.5px]">
                  {passwordError ? (
                    <span className="font-semibold text-[#b3261e]">{passwordError}</span>
                  ) : passwordSaved ? (
                    <span className="font-semibold text-[#16794a]">
                      Password updated. Use it the next time you sign in.
                    </span>
                  ) : (
                    <span className="text-[#5b6770]">Never share this password with anyone.</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={changePassword}
                  className="rounded-full bg-[#001b2c] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#007db6]"
                >
                  {passwordSaved ? "Password Updated" : "Update Password"}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Multi-Factor Authentication
                </p>
                <h2 className="mt-0.5 font-display text-lg font-extrabold text-[#011a29]">
                  Sign-In & Wire Protection
                </h2>
              </div>
              <LockKeyIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 space-y-3">
              <SettingToggle
                title="Biometric Passkey / Face ID"
                desc="Primary sign-in factor for personal & mobile banking"
                checked={passkeyEnabled}
                onChange={() => setPasskeyEnabled(!passkeyEnabled)}
              />
              <SettingToggle
                title="Commercial Soft Token (VIP Access)"
                desc="Required to release outbound Fedwires and ACH payroll batches"
                checked={hardwareToken}
                onChange={() => setHardwareToken(!hardwareToken)}
              />
              <SettingToggle
                title="Dual-Control Approval on Business Wires"
                desc="Require second authorized signer before releasing funds"
                checked={wireDualControl}
                onChange={() => setWireDualControl(!wireDualControl)}
              />

              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#011a29]">Dual-Control Wire Threshold</span>
                  <span className="font-mono font-extrabold text-[#007db6]">
                    {formatCurrency(wireThreshold)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={50000}
                  step={1000}
                  value={wireThreshold}
                  onChange={(e) => setWireThreshold(Number(e.target.value))}
                  className="mt-2.5 w-full accent-[#007db6]"
                />
                <p className="mt-1 text-[10.5px] text-[#5b6770]">
                  Any business wire above {formatCurrency(wireThreshold)} enters the Dual-Control queue.
                </p>
              </div>

              <div className="rounded-sm border border-[#d6e0e7] bg-[#f7fafc] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Transfer PIN
                </p>
                <h3 className="mt-1 text-[13px] font-extrabold text-[#011a29]">Change Transfer PIN</h3>
                <p className="mt-1 text-[11px] text-[#5b6770]">
                  Transfer PIN is required to send money, transfer funds, or release payments.
                </p>

                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={currentTransferPin}
                    onChange={(e) => setCurrentTransferPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="Current PIN"
                    className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 font-mono text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={nextTransferPin}
                    onChange={(e) => setNextTransferPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="New PIN"
                    className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 font-mono text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={confirmTransferPin}
                    onChange={(e) => setConfirmTransferPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="Confirm PIN"
                    className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 font-mono text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10.5px] text-[#5b6770]">
                    New profiles create their transfer PIN during the first outgoing transfer.
                  </p>
                  <button
                    type="button"
                    onClick={changeTransferPin}
                    className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                  >
                    {transferPinSaved ? "PIN Updated" : "Update PIN"}
                  </button>
                </div>

                {transferPinError && (
                  <p className="mt-2 text-[11px] font-semibold text-[#b3261e]">{transferPinError}</p>
                )}
                {transferPinSaved && !transferPinError && (
                  <p className="mt-2 text-[11px] font-semibold text-[#16794a]">
                    Transfer PIN updated successfully.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Real-Time Alerts */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  SMS & Push Notifications
                </p>
                <h2 className="mt-0.5 font-display text-lg font-extrabold text-[#011a29]">
                  Account Alert Rules
                </h2>
              </div>
              <BellRingIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 space-y-3">
              <SettingToggle
                title="Large Debit / Wire Alerts ($500+)"
                desc="Instant SMS & push alert for withdrawals or card authorizations"
                checked={largeDebitAlert}
                onChange={() => setLargeDebitAlert(!largeDebitAlert)}
              />
              <SettingToggle
                title="Positive Pay Morning Exception Digest"
                desc="Daily 8:00 AM PT email & SMS if check discrepancies appear"
                checked={posPayAlert}
                onChange={() => setPosPayAlert(!posPayAlert)}
              />
            </div>
          </div>
        </div>

        {/* Linked External Accounts & Session Log */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  External ACH Funding Sources
                </p>
                <h2 className="mt-0.5 font-display text-lg font-extrabold text-[#011a29]">
                  Linked External Institutions
                </h2>
              </div>
              <LandmarkIcon className="h-5 w-5 text-[#007db6]" />
            </div>
            <div className="mt-4 rounded-sm border border-[#dce3e8] bg-[#f7fafc] p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                Link New External Account
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={externalBankName}
                  onChange={(e) => setExternalBankName(e.target.value)}
                  placeholder="Institution name"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  type="text"
                  value={externalHolderName}
                  onChange={(e) => setExternalHolderName(e.target.value)}
                  placeholder="Account holder name"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={externalRoutingNumber}
                  onChange={(e) => setExternalRoutingNumber(e.target.value.replace(/\D/g, "").slice(0, 9))}
                  placeholder="ABA routing (9 digits)"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 font-mono text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={externalAccountNumber}
                  onChange={(e) => setExternalAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 17))}
                  placeholder="Account number"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 font-mono text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={externalConfirmAccountNumber}
                  onChange={(e) =>
                    setExternalConfirmAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 17))
                  }
                  placeholder="Confirm account number"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 font-mono text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <select
                  value={externalAccountType}
                  onChange={(e) => setExternalAccountType(e.target.value as "Checking" | "Savings")}
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] font-semibold text-[#12242f] outline-none focus:border-[#007db6]"
                >
                  <option value="Checking">Checking</option>
                  <option value="Savings">Savings</option>
                </select>
                <input
                  type="text"
                  value={externalNickname}
                  onChange={(e) => setExternalNickname(e.target.value)}
                  placeholder="Nickname (optional)"
                  className="h-10 rounded-lg border border-[#c9d4dc] bg-white px-3 text-[12px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10.5px] text-[#5b6770]">
                  Linked accounts are verified immediately and ready to add funds or transfer money.
                </p>
                <button
                  type="button"
                  onClick={linkExternalAccount}
                  className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                >
                  {externalLinkSaved ? "Account Linked" : "Link Account"}
                </button>
              </div>
              {externalLinkError && (
                <p className="mt-2 text-[11px] font-semibold text-[#b3261e]">{externalLinkError}</p>
              )}
              {externalLinkSaved && !externalLinkError && (
                <p className="mt-2 text-[11px] font-semibold text-[#16794a]">
                  External account linked & verified successfully. Ready for transfers.
                </p>
              )}
            </div>
            <ul className="mt-4 divide-y divide-[#edf1f4] text-xs">
              {linkedExternalAccounts.map((ext) => (
                <li key={ext.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-[#011a29]">
                        {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank}
                      </p>
                      {ext.status === "Revoked" ? (
                        <span className="rounded-xs bg-[#fdecec] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#b3261e]">
                          Revoked
                        </span>
                      ) : (
                        <span className="rounded-xs bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#16794a]">
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#5b6770]">
                      {ext.accountHolder}
                      {` · ${ext.accountType}`}
                    </p>
                    <p className="text-[11px] text-[#5b6770]">
                      ABA {ext.routingNumber} · •••• {ext.last4}
                    </p>
                    {ext.status === "Revoked" && (
                      <p className="mt-1 text-[10.5px] font-semibold text-[#b3261e]">
                        {ext.revokeReason || "External link revoked by operations — contact support or re-verify."}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenModal && ext.status === "Active" && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenModal({
                              kind: "transfer",
                              defaultFrom: `ext:${ext.id}`,
                            })
                          }
                          className="rounded-full bg-[#007db6] px-3 py-1 text-[10.5px] font-bold text-white transition-colors hover:bg-[#00608c]"
                        >
                          Add Funds
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenModal({
                              kind: "transfer",
                              defaultTo: `ext:${ext.id}`,
                            })
                          }
                          className="rounded-full border border-[#007db6] bg-white px-3 py-1 text-[10.5px] font-bold text-[#007db6] transition-colors hover:bg-[#eef7fb]"
                        >
                          Transfer To
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => unlinkExternalAccount(ext.id)}
                      className="px-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-[#7a8994] transition-colors hover:text-[#b3261e]"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
              {linkedExternalAccounts.length === 0 && (
                <li className="py-4 text-[11.5px] font-semibold text-[#5b6770]">
                  No linked external institutions yet.
                </li>
              )}
            </ul>
          </div>

          {/* Recent Session Audit */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Device & Access Audit
                </p>
                <h2 className="mt-0.5 font-display text-lg font-extrabold text-[#011a29]">
                  Recent Sign-In Activity
                </h2>
              </div>
              <ShieldIcon className="h-5 w-5 text-[#16794a]" />
            </div>
            <ul className="mt-4 divide-y divide-[#edf1f4] text-xs">
              {[
                {
                  device: "Current Browser Session",
                  loc: resolveSessionLocationLabel(profileCity),
                  time: "Active now",
                  ok: true,
                },
                {
                  device: "Mobile Banking · Encrypted Sync",
                  loc: profileCity || resolveSessionLocationLabel(profileCity),
                  time: "Synced with cloud ledger",
                  ok: true,
                },
                {
                  device: "Desktop Portal · Multi-Device Access",
                  loc: profileCity || resolveSessionLocationLabel(profileCity),
                  time: "Verified TLS 1.3",
                  ok: true,
                },
              ].map((s) => (
                <li key={s.device} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-bold text-[#011a29]">{s.device}</p>
                    <p className="text-[11px] text-[#5b6770]">
                      {s.loc} · {s.time}
                    </p>
                  </div>
                  <span className="text-[10px] font-extrabold uppercase text-[#16794a]">Verified</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function SettingToggle({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-sm border border-[#e5eaee] p-3.5">
      <div>
        <p className="text-xs font-bold text-[#011a29]">{title}</p>
        <p className="text-[10.5px] text-[#5b6770]">{desc}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[#007db6]" : "bg-[#c6d1d8]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-4.5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}
