"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { BusinessInfo } from "@/lib/applicant-types";
import {
  EB_MAGALONA_BARANGAYS,
  canUseMainOfficeAsBusinessLocation,
  CORPORATION_NATIONALITY_OPTIONS,
  formatRegistrationNumberInput,
  getOwnerRoleLabel,
  getRegistrationHelperText,
  getRegistrationLabel,
  normalizeEbMagalonaBarangayName,
  requiresCorporationNationality,
  resolveNationalityOnBusinessTypeChange,
} from "@/lib/business-rules";
import { formatOwnerName } from "@/lib/person-name";
import { autoCapitalizeWords } from "@/lib/text-input";
import { NATIONALITY_OPTIONS } from "@/lib/nationality-options";
import {
  buildEbMagalonaBusinessAddress,
  EB_MAGALONA_CITY,
  EB_MAGALONA_COUNTRY,
  EB_MAGALONA_COUNTRY_CODE,
  EB_MAGALONA_PROVINCE,
  EB_MAGALONA_ZIP_CODE,
} from "@/lib/address-options";
import type { AddressOption } from "@/lib/address-types";
import { loadBarangays, loadCities, loadCountries, loadStates } from "@/lib/address-client";
import { FormField } from "@/components/ui/form-field";
import { BusinessNameCheckIndicator } from "@/components/applicant/business-name-check-indicator";
import type { ApplicantBusinessNameCheckResult } from "@/lib/business-name-check-shared";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { BusinessLocationPicker } from "@/components/maps/business-location-picker";
import { PH_MOBILE_HINT, PH_MOBILE_FORMAT_ERROR, handlePhMobileBeforeInput, handlePhMobileKeyDown, sanitizePhMobileInput } from "@/lib/ph-mobile";

interface BusinessInformationFieldsProps {
  value: BusinessInfo;
  onChange: (next: BusinessInfo) => void;
  applicationType?: "NEW" | "RENEWAL" | "CLOSURE";
  lockedFields?: Array<keyof BusinessInfo>;
  fieldErrors?: Partial<Record<keyof BusinessInfo, string>>;
  enableCascadingAddress?: boolean;
  onFieldBlur?: (field: keyof BusinessInfo) => void;
  onClearFieldError?: (field: keyof BusinessInfo) => void;
  onSetFieldError?: (field: keyof BusinessInfo, error: string) => void;
  /** Existing application being edited; excluded from business name matching. */
  applicationId?: string;
  onBusinessNameCheck?: (result: ApplicantBusinessNameCheckResult | null) => void;
}

function fieldLocked(lockedFields: Array<keyof BusinessInfo>, key: keyof BusinessInfo) {
  return lockedFields.includes(key);
}

function fieldClasses(locked: boolean): string {
  if (locked) {
    return "w-full rounded-[var(--radius-control)] border border-[var(--border-color)] px-3.5 py-2.5 text-sm leading-relaxed cursor-not-allowed bg-[var(--muted-surface)] text-[var(--ink-muted)] shadow-inner";
  }
  return "w-full rounded-[var(--radius-control)] border border-[var(--border-color)] px-3.5 py-2.5 text-sm leading-relaxed bg-[var(--surface)] text-[var(--foreground)]";
}

function LockedHint({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 ui-caption">
      <span className="ui-badge bg-[var(--muted-surface)] text-[var(--ink-muted)]">
        Locked
      </span>
      <span>Pulled from the existing business record.</span>
    </p>
  );
}

function CategoryGroup({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-color)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
      <div className="border-b border-[var(--border-color)] pb-2.5">
        <h4 className="text-sm font-semibold text-[var(--foreground)]">{title}</h4>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{description}</p>
      </div>
      {children}
    </div>
  );
}

function normalizeAddressName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.'’,-]/g, " ")
    .replace(/\b(city|municipality)\s+of\b/g, "")
    .replace(/\b(city|municipality|province)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type FetchedAddressList = {
  key: string;
  options: AddressOption[];
  loading: boolean;
  error?: string;
};

const EMPTY_FETCHED_ADDRESS_LIST: FetchedAddressList = {
  key: "",
  options: [],
  loading: false,
};

export function BusinessInformationFields({
  value,
  onChange,
  applicationType,
  lockedFields = [],
  fieldErrors = {},
  enableCascadingAddress = false,
  onFieldBlur,
  onClearFieldError,
  onSetFieldError,
  applicationId,
  onBusinessNameCheck,
}: BusinessInformationFieldsProps) {
  const [localPhoneError, setLocalPhoneError] = useState<string | null>(null);
  const registrationLabel = getRegistrationLabel(value.businessType);
  const registrationHelperText = getRegistrationHelperText(value.businessType);
  const ownerRoleLabel = getOwnerRoleLabel(value.businessType);
  const sexLocked = fieldLocked(lockedFields, "sex");
  const corporationNationalityLocked = fieldLocked(lockedFields, "corporationNationality");
  const businessAddressLocked =
    fieldLocked(lockedFields, "businessAddress") ||
    fieldLocked(lockedFields, "businessStreetAddress") ||
    fieldLocked(lockedFields, "businessBarangay");
  const isMapPinningLocked =
    applicationType === "RENEWAL" ||
    fieldLocked(lockedFields, "businessLatitude") ||
    fieldLocked(lockedFields, "businessLongitude") ||
    businessAddressLocked;
  const showCorporationNationality =
    requiresCorporationNationality(value.businessType) ||
    Boolean(value.corporationNationality) ||
    (corporationNationalityLocked && (value.businessType === "Corporation" || value.businessType === "One Person Corporation"));
  const ownerIdentityLocked =
    fieldLocked(lockedFields, "ownerName") ||
    fieldLocked(lockedFields, "ownerFirstName") ||
    fieldLocked(lockedFields, "ownerMiddleName") ||
    fieldLocked(lockedFields, "ownerSurname") ||
    fieldLocked(lockedFields, "ownerSuffix");
  const nationalityLocked = fieldLocked(lockedFields, "nationality");
  const selectedMainOfficeCountry = (value.mainOfficeCountry ?? "").trim();
  const selectedMainOfficeCountryCode = (value.mainOfficeCountryCode ?? "").trim();
  const selectedMainOfficeProvince = (value.mainOfficeProvince ?? "").trim();
  const selectedMainOfficeProvinceCode = (value.mainOfficeProvinceCode ?? "").trim();
  const selectedMainOfficeCity = (value.mainOfficeCityMunicipality ?? "").trim();
  const isMainOfficePhilippines = /^Philippines$/i.test(selectedMainOfficeCountry) || selectedMainOfficeCountryCode.toUpperCase() === "PH";
  const hasMainOfficeCountry = selectedMainOfficeCountry.length > 0;
  const hasMainOfficeProvince = selectedMainOfficeProvince.length > 0;
  const hasMainOfficeCity = selectedMainOfficeCity.length > 0;
  const sameAsMainOffice = Boolean(value.sameAsMainOffice);
  const mainOfficeBarangayValue = value.mainOfficeBarangay?.trim() ?? "";
  const businessBarangayValue = value.businessBarangay?.trim() ?? "";
  const barangayValue = value.barangay?.trim() ?? "";
  const sameAsMainOfficeAllowed = canUseMainOfficeAsBusinessLocation({
    sameAsMainOffice,
    mainOfficeCountry: value.mainOfficeCountry,
    mainOfficeCountryCode: value.mainOfficeCountryCode,
    mainOfficeProvince: value.mainOfficeProvince,
    mainOfficeCityMunicipality: value.mainOfficeCityMunicipality,
  });

  const [countryOptions, setCountryOptions] = useState<AddressOption[]>([]);
  const [countryLoading, setCountryLoading] = useState(false);
  const [countryError, setCountryError] = useState<string | undefined>();
  const [provinceList, setProvinceList] = useState<FetchedAddressList>(EMPTY_FETCHED_ADDRESS_LIST);
  const [cityList, setCityList] = useState<FetchedAddressList>(EMPTY_FETCHED_ADDRESS_LIST);
  const [barangayList, setBarangayList] = useState<FetchedAddressList>(EMPTY_FETCHED_ADDRESS_LIST);

  const [manualProvinceEntry, setManualProvinceEntry] = useState<boolean | null>(null);
  const [manualCityEntry, setManualCityEntry] = useState<boolean | null>(null);
  const [manualBarangayEntry, setManualBarangayEntry] = useState<boolean | null>(null);

  // Business address barangays: loaded from API, with static EB_MAGALONA_BARANGAYS as fallback.
  const [businessBarangayOptions, setBusinessBarangayOptions] = useState<string[]>([...EB_MAGALONA_BARANGAYS]);
  const [businessBarangayLoading, setBusinessBarangayLoading] = useState(false);

  // Keep refs to latest value/onChange so backfill effects don't re-run on every render.
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    latestValueRef.current = value;
    onChangeRef.current = onChange;
  });

  const provinceFetchKey = selectedMainOfficeCountryCode;
  const provinceOptions = provinceList.key === provinceFetchKey ? provinceList.options : [];
  const provinceLoading = provinceList.key === provinceFetchKey && provinceList.loading;
  const provinceError = provinceList.key === provinceFetchKey ? provinceList.error : undefined;

  const cityFetchKey =
    selectedMainOfficeCountryCode && selectedMainOfficeProvinceCode
      ? `${selectedMainOfficeCountryCode}:${selectedMainOfficeProvinceCode}`
      : "";
  const cityOptions = cityList.key === cityFetchKey ? cityList.options : [];
  const cityLoading = cityList.key === cityFetchKey && cityList.loading;
  const cityError = cityList.key === cityFetchKey ? cityList.error : undefined;

  const selectedMainOfficeCityCode = cityOptions.find(
    (option) =>
      option.name === selectedMainOfficeCity ||
      normalizeAddressName(option.name) === normalizeAddressName(selectedMainOfficeCity)
  )?.value;

  const barangayFetchKey =
    isMainOfficePhilippines &&
    selectedMainOfficeCountryCode &&
    selectedMainOfficeProvince &&
    selectedMainOfficeCity
      ? `${selectedMainOfficeCountryCode}:${selectedMainOfficeProvinceCode}:${selectedMainOfficeCity}:${selectedMainOfficeCityCode ?? ""}`
      : "";
  const barangayOptions = barangayList.key === barangayFetchKey ? barangayList.options : [];
  const barangayLoading = barangayList.key === barangayFetchKey && barangayList.loading;
  const barangayError = barangayList.key === barangayFetchKey ? barangayList.error : undefined;

  const hasMatchedProvinceOption = provinceOptions.some(
    (option) =>
      option.value === value.mainOfficeProvinceCode ||
      option.name === selectedMainOfficeProvince ||
      normalizeAddressName(option.name) === normalizeAddressName(selectedMainOfficeProvince)
  );

  const isProvinceManual =
    manualProvinceEntry !== null
      ? manualProvinceEntry
      : hasMainOfficeCountry &&
        !provinceLoading &&
        (provinceOptions.length === 0 ||
          Boolean(provinceError) ||
          (hasMainOfficeProvince && !hasMatchedProvinceOption));

  const hasMatchedCityOption = cityOptions.some(
    (option) =>
      option.value === selectedMainOfficeCityCode ||
      option.name === selectedMainOfficeCity ||
      normalizeAddressName(option.name) === normalizeAddressName(selectedMainOfficeCity)
  );

  const isCityManual =
    isProvinceManual ||
    (manualCityEntry !== null
      ? manualCityEntry
      : hasMainOfficeProvince &&
        !cityLoading &&
        (cityOptions.length === 0 ||
          Boolean(cityError) ||
          (hasMainOfficeCity && !hasMatchedCityOption)));

  const hasMatchedBarangayOption = barangayOptions.some(
    (option) =>
      option.value === value.mainOfficeBarangay ||
      option.name === mainOfficeBarangayValue ||
      normalizeAddressName(option.name) === normalizeAddressName(mainOfficeBarangayValue)
  );

  const isBarangayManual =
    isCityManual ||
    (manualBarangayEntry !== null
      ? manualBarangayEntry
      : hasMainOfficeCity &&
        !barangayLoading &&
        (barangayOptions.length === 0 ||
          Boolean(barangayError) ||
          (mainOfficeBarangayValue.length > 0 && !hasMatchedBarangayOption)));

  useEffect(() => {
    let active = true;
    setCountryLoading(true);
    loadCountries()
      .then((options) => {
        if (!active) return;
        setCountryOptions(options);
        setCountryError(undefined);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCountryError(error instanceof Error ? error.message : "Address list could not be loaded. Please try again.");
      })
      .finally(() => {
        if (active) setCountryLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!provinceFetchKey) return;

    let active = true;
    setProvinceList({ key: provinceFetchKey, options: [], loading: true });

    loadStates(provinceFetchKey)
      .then((options) => {
        if (!active) return;
        setProvinceList({ key: provinceFetchKey, options, loading: false, error: undefined });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setProvinceList({
          key: provinceFetchKey,
          options: [],
          loading: false,
          error: error instanceof Error ? error.message : "Address list could not be loaded. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [provinceFetchKey]);

  useEffect(() => {
    if (!cityFetchKey) return;

    let active = true;
    setCityList({ key: cityFetchKey, options: [], loading: true });

    loadCities(selectedMainOfficeCountryCode, selectedMainOfficeProvinceCode, selectedMainOfficeProvince)
      .then((options) => {
        if (!active) return;
        setCityList({ key: cityFetchKey, options, loading: false, error: undefined });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCityList({
          key: cityFetchKey,
          options: [],
          loading: false,
          error: error instanceof Error ? error.message : "Address list could not be loaded. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [cityFetchKey, selectedMainOfficeCountryCode, selectedMainOfficeProvinceCode, selectedMainOfficeProvince]);

  useEffect(() => {
    if (!barangayFetchKey) return;

    let active = true;
    setBarangayList({ key: barangayFetchKey, options: [], loading: true });

    loadBarangays({
      countryCode: selectedMainOfficeCountryCode,
      provinceName: selectedMainOfficeProvince,
      cityName: selectedMainOfficeCity,
      provinceCode: selectedMainOfficeProvinceCode,
      cityCode: selectedMainOfficeCityCode,
    })
      .then((options) => {
        if (!active) return;
        setBarangayList({ key: barangayFetchKey, options, loading: false, error: undefined });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setBarangayList({
          key: barangayFetchKey,
          options: [],
          loading: false,
          error: error instanceof Error ? error.message : "Address list could not be loaded. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [
    barangayFetchKey,
    selectedMainOfficeCity,
    selectedMainOfficeCityCode,
    selectedMainOfficeCountryCode,
    selectedMainOfficeProvince,
    selectedMainOfficeProvinceCode,
  ]);

  // Load business address barangays from API on mount; fall back to static list on failure.
  useEffect(() => {
    let active = true;
    setBusinessBarangayLoading(true);
    loadBarangays({
      countryCode: EB_MAGALONA_COUNTRY_CODE,
      provinceName: EB_MAGALONA_PROVINCE,
      cityName: EB_MAGALONA_CITY,
    })
      .then((options) => {
        if (!active) return;
        const names = options
          .map((opt) => normalizeEbMagalonaBarangayName(opt.name))
          .filter(Boolean);
        if (names.length > 0) {
          const uniqueNames = Array.from(new Set(names));
          setBusinessBarangayOptions(uniqueNames);
        }
      })
      .catch(() => {
        // API failed — static fallback is already in state, do nothing.
      })
      .finally(() => {
        if (active) setBusinessBarangayLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep business barangay mirrored to main office barangay only when sameAsMainOffice is enabled.
  useEffect(() => {
    if (!sameAsMainOffice) {
      return;
    }

    if (!sameAsMainOfficeAllowed) {
      return;
    }

    const mainOfficeBarangay = normalizeEbMagalonaBarangayName(mainOfficeBarangayValue);
    if (!mainOfficeBarangay) {
      return;
    }

    if (businessBarangayValue === mainOfficeBarangay && barangayValue === mainOfficeBarangay) {
      return;
    }

    onChangeRef.current({
      ...latestValueRef.current,
      businessBarangay: mainOfficeBarangay,
      barangay: mainOfficeBarangay,
      businessAddress: buildEbMagalonaBusinessAddress({
        barangay: mainOfficeBarangay,
        streetAddress: latestValueRef.current.businessStreetAddress,
      }),
    });
  }, [sameAsMainOffice, sameAsMainOfficeAllowed, mainOfficeBarangayValue, businessBarangayValue, barangayValue, onChange]);

  // Backfill country code from label when options first load (e.g. loading a saved draft).
  useEffect(() => {
    if (!selectedMainOfficeCountry || selectedMainOfficeCountryCode || countryOptions.length === 0) return;
    const match = countryOptions.find((option) => option.label === selectedMainOfficeCountry);
    if (match) {
      onChangeRef.current({ ...latestValueRef.current, mainOfficeCountryCode: match.value });
    }
  }, [countryOptions, selectedMainOfficeCountry, selectedMainOfficeCountryCode]);

  // Backfill province code from label when options first load.
  useEffect(() => {
    if (!selectedMainOfficeProvince || selectedMainOfficeProvinceCode || provinceOptions.length === 0) return;
    const match = provinceOptions.find((option) => option.label === selectedMainOfficeProvince);
    if (match) {
      onChangeRef.current({ ...latestValueRef.current, mainOfficeProvinceCode: match.value });
    }
  }, [provinceOptions, selectedMainOfficeProvince, selectedMainOfficeProvinceCode]);

  // Pin moved: update only coordinates, keep manual address fields intact.
  const handlePickerChange = useCallback(
    (nextValue: { latitude: number; longitude: number } | null) => {
      if (isMapPinningLocked) {
        return;
      }
      const latitude = nextValue == null ? null : Number(nextValue.latitude);
      const longitude = nextValue == null ? null : Number(nextValue.longitude);

      onChangeRef.current({
        ...latestValueRef.current,
        businessLatitude: latitude != null && Number.isFinite(latitude) ? latitude : null,
        businessLongitude: longitude != null && Number.isFinite(longitude) ? longitude : null,
      });
    },
    [isMapPinningLocked]
  );

  const psgcBarangayOptions: AddressOption[] = [
    ...(value.businessBarangay && !businessBarangayOptions.includes(value.businessBarangay)
      ? [{ name: value.businessBarangay, value: value.businessBarangay, label: value.businessBarangay }]
      : []),
    ...businessBarangayOptions.map((brgy) => ({
      name: brgy,
      value: brgy,
      label: brgy,
    })),
  ];

  return (
    <div className="space-y-6">
      <CategoryGroup
        title="Business Identity & Registration"
        description="Registered organization type, government registration numbers, and official business name."
      >
        <div className="grid gap-4 md:grid-cols-2 items-start">
          <FormField
            label="Business Type"
            hint="Select the registered business organization type."
            required
            error={fieldErrors.businessType}
          >
            <select
              data-field-key="businessType"
              aria-label="Business Type"
              className={fieldClasses(fieldLocked(lockedFields, "businessType"))}
              value={value.businessType}
              disabled={fieldLocked(lockedFields, "businessType")}
              onChange={(event) =>
                onChange({
                  ...value,
                  businessType: event.target.value as BusinessInfo["businessType"],
                  nationality: resolveNationalityOnBusinessTypeChange(
                    value.businessType,
                    event.target.value as BusinessInfo["businessType"],
                    value.nationality
                  ),
                  corporationNationality: requiresCorporationNationality(
                    event.target.value as BusinessInfo["businessType"]
                  )
                    ? value.corporationNationality
                    : undefined,
                })
              }
            >
              <option>Sole Proprietorship</option>
              <option>One Person Corporation</option>
              <option>Corporation</option>
              <option>Partnership</option>
              <option>Cooperative</option>
            </select>
            <LockedHint visible={fieldLocked(lockedFields, "businessType")} />
          </FormField>

          <FormField
            label={registrationLabel}
            hint={registrationHelperText}
            required
            error={fieldErrors.registrationNumber}
          >
            <input
              data-field-key="registrationNumber"
              aria-label={registrationLabel}
              className={fieldClasses(fieldLocked(lockedFields, "registrationNumber"))}
              value={value.registrationNumber}
              disabled={fieldLocked(lockedFields, "registrationNumber")}
              autoCapitalize="characters"
              spellCheck={false}
              inputMode={
                value.businessType === "Sole Proprietorship" || value.businessType === "Cooperative"
                  ? "numeric"
                  : undefined
              }
              maxLength={
                value.businessType === "Sole Proprietorship"
                  ? Math.max(7, value.registrationNumber?.length || 0)
                  : value.businessType === "Cooperative"
                    ? Math.max(17, value.registrationNumber?.length || 0)
                    : 20
              }
              onBlur={() => onFieldBlur?.("registrationNumber")}
              onChange={(event) => {
                const formatted = formatRegistrationNumberInput(
                  value.businessType,
                  event.target.value
                );
                if (fieldErrors.registrationNumber && formatted !== value.registrationNumber) {
                  onClearFieldError?.("registrationNumber");
                }
                onChange({ ...value, registrationNumber: formatted });
              }}
            />
            <LockedHint visible={fieldLocked(lockedFields, "registrationNumber")} />
          </FormField>

          <FormField
            label="TIN"
            hint="Enter 9–15 digits (hyphens optional; stored as digits only)."
            required
            error={fieldErrors.tin}
          >
            <input
              data-field-key="tin"
              aria-label="TIN"
              className={fieldClasses(fieldLocked(lockedFields, "tin"))}
              value={value.tin}
              disabled={fieldLocked(lockedFields, "tin")}
              inputMode="numeric"
              maxLength={15}
              pattern="[0-9]{9,15}"
              onChange={(event) => onChange({ ...value, tin: event.target.value })}
            />
            <LockedHint visible={fieldLocked(lockedFields, "tin")} />
          </FormField>

          <FormField
            label="Business Name"
            hint="Use the exact business name on record."
            required
            error={fieldErrors.businessName}
          >
            <input
              data-field-key="businessName"
              aria-label="Business Name"
              className={fieldClasses(fieldLocked(lockedFields, "businessName"))}
              value={value.businessName}
              maxLength={50}
              disabled={fieldLocked(lockedFields, "businessName")}
              autoCapitalize="words"
              onChange={(event) =>
                onChange({ ...value, businessName: autoCapitalizeWords(event.target.value) })
              }
            />
            <LockedHint visible={fieldLocked(lockedFields, "businessName")} />
            {applicationType === "NEW" && !fieldLocked(lockedFields, "businessName") ? (
              <BusinessNameCheckIndicator
                businessName={value.businessName}
                applicationId={applicationId}
                onResult={onBusinessNameCheck}
              />
            ) : null}
          </FormField>

          <FormField
            label="Trade Name"
            hint="Enter the public-facing trade name."
            required
            error={fieldErrors.tradeName}
          >
            <input
              data-field-key="tradeName"
              aria-label="Trade Name"
              className={fieldClasses(fieldLocked(lockedFields, "tradeName"))}
              value={value.tradeName}
              maxLength={50}
              disabled={fieldLocked(lockedFields, "tradeName")}
              autoCapitalize="words"
              onChange={(event) =>
                onChange({ ...value, tradeName: autoCapitalizeWords(event.target.value) })
              }
            />
            <LockedHint visible={fieldLocked(lockedFields, "tradeName")} />
          </FormField>

          {showCorporationNationality ? (
            <FormField
              label="Corporation Nationality"
              hint="Indicate whether the corporation is Filipino-owned or foreign-owned."
              required
              error={fieldErrors.corporationNationality}
            >
              <select
                data-field-key="corporationNationality"
                aria-label="Corporation Nationality"
                className={fieldClasses(corporationNationalityLocked)}
                value={value.corporationNationality ?? ""}
                disabled={corporationNationalityLocked}
                onChange={(event) =>
                  onChange({
                    ...value,
                    corporationNationality: event.target.value as BusinessInfo["corporationNationality"],
                  })
                }
              >
                <option value="" disabled>
                  Select corporation nationality
                </option>
                {value.corporationNationality &&
                !CORPORATION_NATIONALITY_OPTIONS.includes(value.corporationNationality as any) ? (
                  <option value={value.corporationNationality}>{value.corporationNationality}</option>
                ) : null}
                {CORPORATION_NATIONALITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <LockedHint visible={corporationNationalityLocked} />
            </FormField>
          ) : null}
        </div>
      </CategoryGroup>

      <CategoryGroup
        title={`${ownerRoleLabel} Information`}
        description={`Personal and citizenship details of the authorized ${ownerRoleLabel.toLowerCase()}.`}
      >
        <div className="grid gap-4 md:grid-cols-2 items-start">
          <FormField
            label={`${ownerRoleLabel} First Name`}
            hint={`Indicate the authorized ${ownerRoleLabel.toLowerCase()}'s first name.`}
            required
            error={fieldErrors.ownerFirstName ?? fieldErrors.ownerName}
          >
            <input
              data-field-key="ownerFirstName"
              aria-label={`${ownerRoleLabel} First Name`}
              className={fieldClasses(ownerIdentityLocked)}
              value={value.ownerFirstName ?? ""}
              maxLength={50}
              disabled={ownerIdentityLocked}
              autoCapitalize="words"
              onChange={(event) => {
                const ownerFirstName = autoCapitalizeWords(event.target.value);
                onChange({
                  ...value,
                  ownerFirstName,
                  ownerName: formatOwnerName({
                    ownerFirstName,
                    ownerMiddleName: value.ownerMiddleName,
                    ownerLastName: value.ownerSurname,
                    ownerSuffix: value.ownerSuffix,
                    ownerName: value.ownerName,
                  }),
                });
              }}
            />
            <LockedHint visible={ownerIdentityLocked} />
          </FormField>

          <FormField
            label={`${ownerRoleLabel} Middle Name`}
            hint="Optional. Leave blank if not applicable."
            error={fieldErrors.ownerMiddleName}
          >
            <input
              data-field-key="ownerMiddleName"
              aria-label={`${ownerRoleLabel} Middle Name`}
              className={fieldClasses(ownerIdentityLocked)}
              value={value.ownerMiddleName ?? ""}
              maxLength={50}
              disabled={ownerIdentityLocked}
              autoCapitalize="words"
              onChange={(event) => {
                const ownerMiddleName = autoCapitalizeWords(event.target.value);
                onChange({
                  ...value,
                  ownerMiddleName,
                  ownerName: formatOwnerName({
                    ownerFirstName: value.ownerFirstName,
                    ownerMiddleName,
                    ownerLastName: value.ownerSurname,
                    ownerSuffix: value.ownerSuffix,
                    ownerName: value.ownerName,
                  }),
                });
              }}
            />
            <LockedHint visible={ownerIdentityLocked} />
          </FormField>

          <FormField
            label={`${ownerRoleLabel} Surname`}
            hint={`Indicate the authorized ${ownerRoleLabel.toLowerCase()}'s surname.`}
            required
            error={fieldErrors.ownerSurname ?? fieldErrors.ownerName}
          >
            <input
              data-field-key="ownerSurname"
              aria-label={`${ownerRoleLabel} Surname`}
              className={fieldClasses(ownerIdentityLocked)}
              value={value.ownerSurname ?? ""}
              maxLength={50}
              disabled={ownerIdentityLocked}
              autoCapitalize="words"
              onChange={(event) => {
                const ownerSurname = autoCapitalizeWords(event.target.value);
                onChange({
                  ...value,
                  ownerSurname,
                  ownerName: formatOwnerName({
                    ownerFirstName: value.ownerFirstName,
                    ownerMiddleName: value.ownerMiddleName,
                    ownerLastName: ownerSurname,
                    ownerSuffix: value.ownerSuffix,
                    ownerName: value.ownerName,
                  }),
                });
              }}
            />
            <LockedHint visible={ownerIdentityLocked} />
          </FormField>

          <FormField
            label={`${ownerRoleLabel} Suffix`}
            hint="Optional. Examples: Jr, Sr, III."
            error={fieldErrors.ownerSuffix}
          >
            <input
              data-field-key="ownerSuffix"
              aria-label={`${ownerRoleLabel} Suffix`}
              className={fieldClasses(ownerIdentityLocked)}
              value={value.ownerSuffix ?? ""}
              maxLength={10}
              disabled={ownerIdentityLocked}
              onChange={(event) => {
                const ownerSuffix = autoCapitalizeWords(event.target.value);
                onChange({
                  ...value,
                  ownerSuffix,
                  ownerName: formatOwnerName({
                    ownerFirstName: value.ownerFirstName,
                    ownerMiddleName: value.ownerMiddleName,
                    ownerLastName: value.ownerSurname,
                    ownerSuffix,
                    ownerName: value.ownerName,
                  }),
                });
              }}
            />
            <LockedHint visible={ownerIdentityLocked} />
          </FormField>

          <FormField
            label="Sex"
            hint="Select the owner or president's sex."
            error={fieldErrors.sex}
          >
            <select
              data-field-key="sex"
              aria-label="Sex"
              className={fieldClasses(sexLocked)}
              value={value.sex ?? ""}
              disabled={sexLocked}
              onChange={(event) =>
                onChange({ ...value, sex: event.target.value || undefined })
              }
            >
              <option value="">Not specified</option>
              {value.sex && !["", "Male", "Female", "Prefer not to say"].includes(value.sex) ? (
                <option value={value.sex}>{value.sex}</option>
              ) : null}
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
            <LockedHint visible={sexLocked} />
          </FormField>

          <FormField
            label="Nationality"
            hint="Select the owner/applicant nationality."
            required
            error={fieldErrors.nationality}
          >
            <select
              data-field-key="nationality"
              aria-label="Nationality"
              className={fieldClasses(nationalityLocked)}
              value={value.nationality}
              disabled={nationalityLocked}
              onChange={(event) => onChange({ ...value, nationality: event.target.value })}
            >
              <option value="" disabled>
                Select nationality
              </option>
              {NATIONALITY_OPTIONS.map((nat) => (
                <option key={nat} value={nat}>
                  {nat}
                </option>
              ))}
            </select>
            <LockedHint visible={fieldLocked(lockedFields, "nationality")} />
          </FormField>
        </div>
      </CategoryGroup>

      <CategoryGroup
        title="Contact Information"
        description="Active email and contact numbers for official application updates and notifications."
      >
        <div className="grid gap-4 md:grid-cols-2 items-start">
          <FormField
            label="Email"
            hint="Use an active email address for notifications."
            required
            error={fieldErrors.email}
          >
            <input
              data-field-key="email"
              type="email"
              aria-label="Email"
              className={fieldClasses(fieldLocked(lockedFields, "email"))}
              value={value.email}
              maxLength={255}
              disabled={fieldLocked(lockedFields, "email")}
              onChange={(event) => onChange({ ...value, email: event.target.value })}
            />
          </FormField>

          <FormField
            label="Mobile Number"
            hint={PH_MOBILE_HINT}
            required
            error={fieldErrors.phone || localPhoneError || undefined}
          >
            <input
              data-field-key="phone"
              aria-label="Mobile Number"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              pattern="^09\d{9}$"
              maxLength={11}
              className={fieldClasses(fieldLocked(lockedFields, "phone"))}
              value={value.phone}
              disabled={fieldLocked(lockedFields, "phone")}
              onKeyDown={(event) => handlePhMobileKeyDown(event)}
              onBeforeInput={(event) =>
                handlePhMobileBeforeInput(event.nativeEvent as InputEvent)
              }
              onChange={(event) => {
                const raw = event.target.value;
                const phone = sanitizePhMobileInput(raw);
                onChange({ ...value, phone });

                if (!phone) {
                  setLocalPhoneError(null);
                  onClearFieldError?.("phone");
                } else if (phone.length === 11) {
                  if (/^09\d{9}$/.test(phone)) {
                    setLocalPhoneError(null);
                    onClearFieldError?.("phone");
                  } else {
                    setLocalPhoneError(PH_MOBILE_FORMAT_ERROR);
                    onSetFieldError?.("phone", PH_MOBILE_FORMAT_ERROR);
                  }
                } else if (!phone.startsWith("09") && (phone.length >= 2 || (phone.length === 1 && phone !== "0"))) {
                  setLocalPhoneError(PH_MOBILE_FORMAT_ERROR);
                  onSetFieldError?.("phone", PH_MOBILE_FORMAT_ERROR);
                } else if (fieldErrors.phone || localPhoneError) {
                  setLocalPhoneError(PH_MOBILE_FORMAT_ERROR);
                  onSetFieldError?.("phone", PH_MOBILE_FORMAT_ERROR);
                }
              }}
              onPaste={(event) => {
                event.preventDefault();
                const phone = sanitizePhMobileInput(event.clipboardData.getData("text"));
                onChange({ ...value, phone });
                if (phone.length === 11 && /^09\d{9}$/.test(phone)) {
                  setLocalPhoneError(null);
                  onClearFieldError?.("phone");
                } else {
                  setLocalPhoneError(PH_MOBILE_FORMAT_ERROR);
                  onSetFieldError?.("phone", PH_MOBILE_FORMAT_ERROR);
                }
              }}
              onBlur={() => {
                if (value.phone && !/^09\d{9}$/.test(value.phone)) {
                  setLocalPhoneError(PH_MOBILE_FORMAT_ERROR);
                  onSetFieldError?.("phone", PH_MOBILE_FORMAT_ERROR);
                }
                onFieldBlur?.("phone");
              }}
            />
          </FormField>

          <FormField
            label="Telephone Number"
            hint="Optional landline or office number, if applicable."
            error={fieldErrors.telephone}
          >
            <input
              data-field-key="telephone"
              aria-label="Telephone Number"
              className={fieldClasses(fieldLocked(lockedFields, "telephone"))}
              value={value.telephone ?? ""}
              maxLength={20}
              disabled={fieldLocked(lockedFields, "telephone")}
              onChange={(event) => onChange({ ...value, telephone: event.target.value })}
            />
          </FormField>
        </div>
      </CategoryGroup>

      <CategoryGroup
        title="Main Office Address"
        description="Official principal office or mailing address of the business."
      >
        <div className="grid gap-4 md:grid-cols-2 items-start">
          {enableCascadingAddress ? (
            <>
              <FormField
                label="Main Office Country"
                hint="Main office or mailing address country."
                required
                error={fieldErrors.mainOfficeCountry}
              >
                <div data-field-key="mainOfficeCountry">
                  <SearchableSelect
                    ariaLabel="Main Office Country"
                    options={countryOptions}
                    value={value.mainOfficeCountryCode ?? ""}
                    selectedLabel={value.mainOfficeCountry ?? ""}
                    loading={countryLoading}
                    error={countryError}
                    onChange={(nextCountry) => {
                      setManualProvinceEntry(null);
                      setManualCityEntry(null);
                      setManualBarangayEntry(null);
                      onChange({
                        ...value,
                        mainOfficeCountry: nextCountry.name,
                        mainOfficeCountryCode: nextCountry.value,
                        mainOfficeProvince: "",
                        mainOfficeProvinceCode: "",
                        mainOfficeCityMunicipality: "",
                        mainOfficeBarangay: "",
                        mainOfficeStreetAddress: "",
                      });
                    }}
                    disabled={fieldLocked(lockedFields, "mainOfficeCountry")}
                    placeholder="Select country"
                  />
                </div>
              </FormField>

              <FormField
                label="Main Office Province / State"
                hint={
                  isProvinceManual
                    ? "Enter province, state, or region for main office address."
                    : "Select province/state for main office address."
                }
                required
                error={fieldErrors.mainOfficeProvince}
              >
                <div data-field-key="mainOfficeProvince" className="space-y-1.5">
                  {isProvinceManual ? (
                    <input
                      type="text"
                      data-field-key="mainOfficeProvince"
                      aria-label="Main Office Province / State"
                      className={fieldClasses(fieldLocked(lockedFields, "mainOfficeProvince"))}
                      value={value.mainOfficeProvince ?? ""}
                      maxLength={50}
                      placeholder={
                        !hasMainOfficeCountry
                          ? "Select country first"
                          : "Enter province, state, or region"
                      }
                      disabled={fieldLocked(lockedFields, "mainOfficeProvince") || !hasMainOfficeCountry}
                      onChange={(event) => {
                        setManualCityEntry(null);
                        setManualBarangayEntry(null);
                        onChange({
                          ...value,
                          mainOfficeProvince: event.target.value,
                          mainOfficeProvinceCode: "",
                        });
                      }}
                    />
                  ) : (
                    <SearchableSelect
                      ariaLabel="Main Office Province / State"
                      options={provinceOptions}
                      value={value.mainOfficeProvinceCode ?? ""}
                      selectedLabel={value.mainOfficeProvince ?? ""}
                      loading={provinceLoading}
                      error={provinceError}
                      onChange={(nextProvince) => {
                        setManualCityEntry(null);
                        setManualBarangayEntry(null);
                        onChange({
                          ...value,
                          mainOfficeProvince: nextProvince.name,
                          mainOfficeProvinceCode: nextProvince.value,
                          mainOfficeCityMunicipality: "",
                          mainOfficeBarangay: "",
                          mainOfficeStreetAddress: "",
                        });
                      }}
                      disabled={fieldLocked(lockedFields, "mainOfficeProvince") || !hasMainOfficeCountry}
                      placeholder={!hasMainOfficeCountry ? "Select country first" : "Select province/state"}
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    {hasMainOfficeCountry && !provinceLoading && provinceOptions.length === 0 ? (
                      <span className="text-[var(--ink-muted)]">
                        No places listed under this country. You can enter text manually.
                      </span>
                    ) : provinceError ? (
                      <span className="text-[var(--danger,#dc2626)]">
                        Unable to load places for this country. You can enter text manually.
                      </span>
                    ) : null}

                    {provinceOptions.length > 0 && !fieldLocked(lockedFields, "mainOfficeProvince") ? (
                      isProvinceManual ? (
                        <button
                          type="button"
                          onClick={() => setManualProvinceEntry(false)}
                          className="ml-auto font-medium text-[var(--brand-primary)] hover:underline focus:outline-none"
                        >
                          Choose from list
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setManualProvinceEntry(true)}
                          className="ml-auto font-medium text-[var(--brand-primary)] hover:underline focus:outline-none"
                        >
                          Can&apos;t find in list? Enter text manually
                        </button>
                      )
                    ) : null}
                  </div>
                </div>
              </FormField>

              <FormField
                label="Main Office City / Municipality"
                hint={
                  isCityManual
                    ? "Enter city or municipality for main office address."
                    : "Select city/municipality for main office address."
                }
                required
                error={fieldErrors.mainOfficeCityMunicipality}
              >
                <div data-field-key="mainOfficeCityMunicipality" className="space-y-1.5">
                  {isCityManual ? (
                    <input
                      type="text"
                      data-field-key="mainOfficeCityMunicipality"
                      aria-label="Main Office City / Municipality"
                      className={fieldClasses(fieldLocked(lockedFields, "mainOfficeCityMunicipality"))}
                      value={value.mainOfficeCityMunicipality ?? ""}
                      maxLength={50}
                      placeholder={
                        !hasMainOfficeCountry
                          ? "Select country first"
                          : !hasMainOfficeProvince
                            ? (isProvinceManual ? "Enter province/state first" : "Select province/state first")
                            : "Enter city or municipality"
                      }
                      disabled={
                        fieldLocked(lockedFields, "mainOfficeCityMunicipality") ||
                        !hasMainOfficeCountry ||
                        !hasMainOfficeProvince
                      }
                      onChange={(event) => {
                        setManualBarangayEntry(null);
                        onChange({
                          ...value,
                          mainOfficeCityMunicipality: event.target.value,
                        });
                      }}
                    />
                  ) : (
                    <SearchableSelect
                      ariaLabel="Main Office City / Municipality"
                      options={cityOptions}
                      value={selectedMainOfficeCityCode ?? value.mainOfficeCityMunicipality ?? ""}
                      selectedLabel={value.mainOfficeCityMunicipality ?? ""}
                      loading={cityLoading}
                      error={cityError}
                      onChange={(nextCityMunicipality) => {
                        setManualBarangayEntry(null);
                        onChange({
                          ...value,
                          mainOfficeCityMunicipality: nextCityMunicipality.name,
                          mainOfficeBarangay: "",
                          mainOfficeStreetAddress: "",
                        });
                      }}
                      disabled={
                        fieldLocked(lockedFields, "mainOfficeCityMunicipality") ||
                        !hasMainOfficeCountry ||
                        !hasMainOfficeProvince
                      }
                      placeholder={
                        !hasMainOfficeCountry
                          ? "Select country first"
                          : !hasMainOfficeProvince
                            ? (isProvinceManual ? "Enter province/state first" : "Select province/state first")
                            : "Select city/municipality"
                      }
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    {hasMainOfficeProvince && !cityLoading && cityOptions.length === 0 && !isProvinceManual ? (
                      <span className="text-[var(--ink-muted)]">
                        No cities listed for this province/state. You can enter text manually.
                      </span>
                    ) : cityError && !isProvinceManual ? (
                      <span className="text-[var(--danger,#dc2626)]">
                        Unable to load cities for this location. You can enter text manually.
                      </span>
                    ) : null}

                    {cityOptions.length > 0 && !isProvinceManual && !fieldLocked(lockedFields, "mainOfficeCityMunicipality") ? (
                      isCityManual ? (
                        <button
                          type="button"
                          onClick={() => setManualCityEntry(false)}
                          className="ml-auto font-medium text-[var(--brand-primary)] hover:underline focus:outline-none"
                        >
                          Choose from list
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setManualCityEntry(true)}
                          className="ml-auto font-medium text-[var(--brand-primary)] hover:underline focus:outline-none"
                        >
                          Can&apos;t find in list? Enter text manually
                        </button>
                      )
                    ) : null}
                  </div>
                </div>
              </FormField>

              {hasMainOfficeCountry && isMainOfficePhilippines ? (
                <FormField
                  label="Main Office Barangay"
                  hint={
                    isBarangayManual
                      ? "Enter barangay for Philippine main office address."
                      : "Barangay is required for Philippine main office addresses."
                  }
                  required
                  error={fieldErrors.mainOfficeBarangay}
                >
                  <div data-field-key="mainOfficeBarangay" className="space-y-1.5">
                    {isBarangayManual ? (
                      <input
                        type="text"
                        data-field-key="mainOfficeBarangay"
                        aria-label="Main Office Barangay"
                        className={fieldClasses(fieldLocked(lockedFields, "mainOfficeBarangay"))}
                        value={value.mainOfficeBarangay ?? ""}
                        maxLength={50}
                        placeholder={
                          !hasMainOfficeCountry
                            ? "Select country first"
                            : !hasMainOfficeProvince
                              ? (isProvinceManual ? "Enter province/state first" : "Select province/state first")
                              : !hasMainOfficeCity
                                ? (isCityManual ? "Enter city/municipality first" : "Select city/municipality first")
                                : "Enter barangay"
                        }
                        disabled={
                          fieldLocked(lockedFields, "mainOfficeBarangay") ||
                          !hasMainOfficeCountry ||
                          !hasMainOfficeProvince ||
                          !hasMainOfficeCity
                        }
                        onChange={(event) => {
                          const brgy = event.target.value;
                          onChange({
                            ...value,
                            mainOfficeBarangay: brgy,
                            ...(value.sameAsMainOffice && sameAsMainOfficeAllowed
                              ? {
                                  businessBarangay: normalizeEbMagalonaBarangayName(brgy),
                                  barangay: normalizeEbMagalonaBarangayName(brgy),
                                  businessAddress: buildEbMagalonaBusinessAddress({
                                    barangay: normalizeEbMagalonaBarangayName(brgy),
                                    streetAddress: value.businessStreetAddress,
                                  }),
                                }
                              : {}),
                            mainOfficeStreetAddress: "",
                          });
                        }}
                      />
                    ) : (
                      <SearchableSelect
                        ariaLabel="Main Office Barangay"
                        options={barangayOptions}
                        value={value.mainOfficeBarangay ?? ""}
                        selectedLabel={value.mainOfficeBarangay ?? ""}
                        loading={barangayLoading}
                        error={barangayError}
                        onChange={(nextBarangay) =>
                          onChange({
                            ...value,
                            mainOfficeBarangay: nextBarangay.name,
                            ...(value.sameAsMainOffice && sameAsMainOfficeAllowed
                              ? {
                                  businessBarangay: normalizeEbMagalonaBarangayName(nextBarangay.name),
                                  barangay: normalizeEbMagalonaBarangayName(nextBarangay.name),
                                  businessAddress: buildEbMagalonaBusinessAddress({
                                    barangay: normalizeEbMagalonaBarangayName(nextBarangay.name),
                                    streetAddress: value.businessStreetAddress,
                                  }),
                                }
                              : {}),
                            mainOfficeStreetAddress: "",
                          })
                        }
                        disabled={
                          fieldLocked(lockedFields, "mainOfficeBarangay") ||
                          !hasMainOfficeCountry ||
                          !hasMainOfficeProvince ||
                          !hasMainOfficeCity
                        }
                        placeholder={
                          !hasMainOfficeCountry
                            ? "Select country first"
                            : !hasMainOfficeProvince
                              ? (isProvinceManual ? "Enter province/state first" : "Select province/state first")
                              : !hasMainOfficeCity
                                ? (isCityManual ? "Enter city/municipality first" : "Select city/municipality first")
                                : "Select barangay"
                        }
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      {hasMainOfficeCity && !barangayLoading && barangayOptions.length === 0 && !isCityManual ? (
                        <span className="text-[var(--ink-muted)]">
                          No barangays listed for this city. You can enter text manually.
                        </span>
                      ) : barangayError && !isCityManual ? (
                        <span className="text-[var(--danger,#dc2626)]">
                          Unable to load barangays for this city. You can enter text manually.
                        </span>
                      ) : null}

                      {barangayOptions.length > 0 && !isCityManual && !fieldLocked(lockedFields, "mainOfficeBarangay") ? (
                        isBarangayManual ? (
                          <button
                            type="button"
                            onClick={() => setManualBarangayEntry(false)}
                            className="ml-auto font-medium text-[var(--brand-primary)] hover:underline focus:outline-none"
                          >
                            Choose from list
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setManualBarangayEntry(true)}
                            className="ml-auto font-medium text-[var(--brand-primary)] hover:underline focus:outline-none"
                          >
                            Can&apos;t find in list? Enter text manually
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>
                </FormField>
              ) : null}

              {hasMainOfficeCountry && !isMainOfficePhilippines ? (
                <FormField
                  label="Main Office Street / Address Line"
                  hint="Enter street, building, unit, or mailing line for main office."
                  required
                  error={fieldErrors.mainOfficeStreetAddress}
                >
                  <input
                    data-field-key="mainOfficeStreetAddress"
                    aria-label="Main Office Street / Address Line"
                    className={fieldClasses(fieldLocked(lockedFields, "mainOfficeStreetAddress"))}
                    value={value.mainOfficeStreetAddress ?? ""}
                    maxLength={100}
                    disabled={
                      fieldLocked(lockedFields, "mainOfficeStreetAddress") ||
                      !hasMainOfficeCountry ||
                      !hasMainOfficeProvince ||
                      !hasMainOfficeCity
                    }
                    placeholder={
                      !hasMainOfficeCountry
                        ? "Select country first"
                        : !hasMainOfficeProvince
                          ? (isProvinceManual ? "Enter province/state first" : "Select province/state first")
                          : !hasMainOfficeCity
                            ? (isCityManual ? "Enter city/municipality first" : "Select city/municipality first")
                            : "Enter street, building, unit, or mailing line"
                    }
                    onChange={(event) => onChange({ ...value, mainOfficeStreetAddress: event.target.value })}
                  />
                </FormField>
              ) : null}

              <FormField
                label="Main Office Zip Code"
                hint="Postal / ZIP code of the main office address (optional)."
                error={fieldErrors.mainOfficeZipCode}
              >
                <input
                  data-field-key="mainOfficeZipCode"
                  aria-label="Main Office Zip Code"
                  inputMode="numeric"
                  maxLength={10}
                  className={fieldClasses(fieldLocked(lockedFields, "mainOfficeZipCode"))}
                  value={value.mainOfficeZipCode ?? ""}
                  disabled={fieldLocked(lockedFields, "mainOfficeZipCode")}
                  placeholder="e.g., 6118"
                  onChange={(event) =>
                    onChange({ ...value, mainOfficeZipCode: event.target.value.replace(/[^0-9A-Za-z-]/g, "") })
                  }
                />
              </FormField>

              <div className="md:col-span-2">
                <FormField
                  label="Main Office Address (Auto-generated)"
                  hint="Generated from address fields above."
                  required
                  error={fieldErrors.mainOfficeAddress}
                >
                  {value.mainOfficeAddress ? (
                    <div className={fieldClasses(true)}>
                      <span data-field-key="mainOfficeAddress">{value.mainOfficeAddress}</span>
                    </div>
                  ) : (
                    <div className="w-full rounded-[var(--radius-control)] border border-dashed border-[var(--border-color)] bg-[var(--muted-surface)] px-3.5 py-2.5 text-sm italic text-[var(--ink-muted)]">
                      Complete address fields to generate full address.
                    </div>
                  )}
                </FormField>
              </div>
            </>
          ) : (
            <div className="md:col-span-2">
              <FormField
                label="Main Office Address"
                hint="Enter the full official main office address, including house/building number, street, barangay, city/municipality, province, and ZIP code if available."
                required
                error={fieldErrors.mainOfficeAddress}
              >
                <input
                  data-field-key="mainOfficeAddress"
                  aria-label="Main Office Address"
                  className={fieldClasses(fieldLocked(lockedFields, "mainOfficeAddress"))}
                  value={value.mainOfficeAddress}
                  maxLength={100}
                  disabled={fieldLocked(lockedFields, "mainOfficeAddress")}
                  onChange={(event) => onChange({ ...value, mainOfficeAddress: event.target.value })}
                />
                <LockedHint visible={fieldLocked(lockedFields, "mainOfficeAddress")} />
              </FormField>
            </div>
          )}
        </div>
      </CategoryGroup>

      <CategoryGroup
        title="Business Address & Location (Place of Operation)"
        description="Operating location inside Enrique B. Magalona and map coordinates."
      >
        <div>
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-1">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                Business Address / Place of Operation
              </p>
            </div>
            <LockedHint visible={businessAddressLocked} />
            <label className="mt-1 mb-3 inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]">
              <input
                type="checkbox"
                checked={Boolean(value.sameAsMainOffice)}
                disabled={businessAddressLocked}
                onChange={(event) => onChange({ ...value, sameAsMainOffice: event.target.checked })}
              />
              Use Main Office Barangay for Business Address
            </label>
            {value.sameAsMainOffice && !sameAsMainOfficeAllowed ? (
              <p className="mb-2 rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2 text-sm text-[var(--warning)]">
                Main Office Address is outside EB Magalona. Please enter the Business Address separately.
              </p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-[var(--radius-card)] border border-[var(--border-color)] bg-[var(--muted-surface)] p-3.5 sm:p-4 mb-4">
            <p className="text-sm font-semibold text-[var(--foreground)]">Fixed Business Location</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-start">
              <FormField
                label="Country"
                hint="Business location country."
                required
              >
                <div className={fieldClasses(true)}>
                  {EB_MAGALONA_COUNTRY}
                </div>
              </FormField>

              <FormField
                label="Province"
                hint="Business location province."
                required
              >
                <div className={fieldClasses(true)}>
                  {EB_MAGALONA_PROVINCE}
                </div>
              </FormField>

              <FormField
                label="City / Municipality"
                hint="Business location city."
                required
              >
                <div className={fieldClasses(true)}>
                  {EB_MAGALONA_CITY}
                </div>
              </FormField>

              <FormField
                label="Zip Code"
                hint="Fixed postal code for EB Magalona."
                required
              >
                <div className={fieldClasses(true)} data-field-key="businessZipCode">
                  {value.businessZipCode || EB_MAGALONA_ZIP_CODE}
                </div>
              </FormField>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 items-start mb-4">
            <FormField
              label="Barangay"
              hint="Search barangay via PSGC. If your location is not found, leave blank and enter your Business Address manually."
              error={fieldErrors.businessBarangay}
            >
              <div data-field-key="businessBarangay">
                <SearchableSelect
                  ariaLabel="Barangay"
                  options={psgcBarangayOptions}
                  value={value.businessBarangay ?? ""}
                  selectedLabel={value.businessBarangay ?? ""}
                  loading={businessBarangayLoading}
                  placeholder={businessBarangayLoading ? "Loading PSGC barangays…" : "Search barangay via PSGC (optional)…"}
                  disabled={businessBarangayLoading || businessAddressLocked}
                  onChange={(nextOption) => {
                    const newBarangay = nextOption.name ? normalizeEbMagalonaBarangayName(nextOption.name) : undefined;
                    const newAddress = buildEbMagalonaBusinessAddress({
                      barangay: newBarangay,
                      streetAddress: value.businessStreetAddress,
                    });
                    onChange({
                      ...value,
                      businessBarangay: newBarangay,
                      barangay: newBarangay,
                      businessAddress: newAddress || value.businessAddress,
                    });
                    onClearFieldError?.("businessBarangay");
                    if (newAddress) {
                      onClearFieldError?.("businessAddress");
                    }
                  }}
                />
              </div>
              <LockedHint visible={businessAddressLocked} />
              {value.businessBarangay && !businessAddressLocked ? (
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-muted)]">Selected: {value.businessBarangay}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({
                        ...value,
                        businessBarangay: undefined,
                        barangay: undefined,
                      });
                      onClearFieldError?.("businessBarangay");
                    }}
                    className="text-[var(--primary)] hover:underline font-medium"
                  >
                    Clear PSGC search
                  </button>
                </div>
              ) : null}
            </FormField>

            <FormField
              label="Business Street / Purok / Building / Unit"
              hint="Street name, purok, building number, or unit (optional details)."
              error={fieldErrors.businessStreetAddress}
            >
              <input
                data-field-key="businessStreetAddress"
                aria-label="Business Street / Purok / Building / Unit"
                className={fieldClasses(businessAddressLocked)}
                value={value.businessStreetAddress ?? ""}
                maxLength={100}
                disabled={businessAddressLocked}
                readOnly={businessAddressLocked}
                onChange={(event) => {
                  const newStreet = event.target.value;
                  const updatedAddress = value.businessBarangay
                    ? buildEbMagalonaBusinessAddress({
                        barangay: value.businessBarangay,
                        streetAddress: newStreet,
                      })
                    : (value.businessAddress || newStreet);
                  onChange({
                    ...value,
                    businessStreetAddress: newStreet,
                    streetAddress: newStreet,
                    businessAddress: updatedAddress,
                  });
                  onClearFieldError?.("businessStreetAddress");
                  if (updatedAddress) {
                    onClearFieldError?.("businessAddress");
                  }
                }}
                placeholder="e.g., 123 Main St, Purok 5, or Building A Unit 201"
              />
              <LockedHint visible={businessAddressLocked} />
            </FormField>
          </div>

          <FormField
            label="Business Address"
            hint="Full official business address / place of operation (required before submitting). Enter manually if not found in PSGC search."
            required
            error={fieldErrors.businessAddress}
          >
            <input
              data-field-key="businessAddress"
              aria-label="Business Address"
              className={fieldClasses(businessAddressLocked)}
              value={value.businessAddress ?? ""}
              maxLength={100}
              disabled={businessAddressLocked}
              readOnly={businessAddressLocked}
              placeholder="e.g., 123 Main St, Purok 5, Poblacion 1, EB Magalona, Negros Occidental"
              onChange={(event) => {
                const nextAddress = event.target.value;
                onChange({
                  ...value,
                  businessAddress: nextAddress,
                });
                onClearFieldError?.("businessAddress");
              }}
              onBlur={() => onFieldBlur?.("businessAddress")}
            />
            <LockedHint visible={businessAddressLocked} />
            {!value.businessBarangay && !businessAddressLocked ? (
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Manual address entry enabled. This Business Address is required and will be saved as your official place of operation.
              </p>
            ) : null}
          </FormField>

          <div className="mt-4">
            <div data-field-key="businessLatitude" />
            <div data-field-key="businessLongitude" />
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-semibold text-[var(--ink-base)]">
                Mapping Pinning
              </label>
              {isMapPinningLocked ? (
                <span className="inline-flex items-center rounded-full bg-[var(--muted-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)] border border-[var(--border-color)]">
                  Locked
                </span>
              ) : null}
            </div>
            <LockedHint visible={isMapPinningLocked} />
            <BusinessLocationPicker
              value={
                value.businessLatitude != null && value.businessLongitude != null
                  ? { latitude: value.businessLatitude, longitude: value.businessLongitude }
                  : null
              }
              onChange={handlePickerChange}
              readOnly={isMapPinningLocked}
              error={fieldErrors.businessLatitude ?? fieldErrors.businessLongitude}
            />
            {Number.isFinite(value.businessLatitude) && Number.isFinite(value.businessLongitude) ? (
              <p className="mt-2 text-xs font-medium text-[var(--success)]">
                Pinned coordinates: {value.businessLatitude.toFixed(6)}, {value.businessLongitude.toFixed(6)}
              </p>
            ) : null}
          </div>
        </div>
      </CategoryGroup>
    </div>
  );
}
