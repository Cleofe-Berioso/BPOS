"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { InfoBanner } from "@/components/ui/info-banner";
import { RoleBadge } from "@/components/ui/role-badge";
import { StatCard } from "@/components/ui/stat-card";
import { SectionCard } from "@/components/ui/section-card";
import { ReportRecordViewTrigger } from "@/components/print/reports/report-record-view-modal";
import { FormField } from "@/components/ui/form-field";
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { actionButtonStyles } from "@/components/ui/action-button";
import type { PaginationPageSize } from "@/lib/pagination";
import {
  superadminAuditPillClass,
  superadminFormControlClass,
  superadminFormPanelClass,
  superadminPanelClass,
  superadminTableClass,
} from "@/components/superadmin/superadmin-ui-styles";

import { FIXED_FEE_CLASSIFICATION } from "@/lib/fee-constants";

type Flash = { type: "success" | "danger" | "info"; message: string } | null;

type FeeCategoryOption = {
  key: string;
  label: string;
  classifications: string[];
  isCustom?: boolean;
};

type FeePriceMovement =
  | "HIGHER_BEFORE"
  | "LOWER_BEFORE"
  | "INITIAL"
  | "DELETED"
  | "SAME";

type FeePriceHistoryItem = {
  id: string;
  category: string;
  categoryLabel: string;
  classification: string;
  previousAmount: number | null;
  newAmount: number;
  priceMovement: FeePriceMovement;
  priceWasHighBefore: boolean;
  priceWasLowBefore: boolean;
  difference: number;
  percentChange: number | null;
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  description: string;
  createdAt: string;
};

type FeeHistoryResponse = {
  success?: boolean;
  history?: FeePriceHistoryItem[];
  summary?: {
    totalCount: number;
    higherBeforeCount: number;
    lowerBeforeCount: number;
    initialCount: number;
    distinctCategoriesCount: number;
  };
  error?: string;
};

type CategoryResponse = {
  success?: boolean;
  category?: FeeCategoryOption;
  categories?: FeeCategoryOption[];
  error?: string;
};

type FeeItem = {
  id: string;
  category: string;
  classification: string;
  amount: number;
  isActive: boolean;
  updatedAt: string;
};

type Penalties = {
  id: string;
  renewalSurchargePercent: number;
  monthlyInterestPercent: number;
  liquorTobaccoAddOnPercent: number;
  powerDistributionFixedFee: number;
  privatePortFixedFee: number;
  updatedAt: string;
};

type RenewalExtension = {
  id: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  waiveSurcharge: boolean;
  waiveInterest: boolean;
  updatedAt: string;
};

type JitPortalEnforcementResult = {
  casesEnforced: number;
  affectedInspectionIds: string[];
  details: Array<{
    inspectionId: string;
    businessRegistrationNumber: string;
    nonComplianceType: string;
    previousStatus: string;
    newStatus: string;
  }>;
};

type JitPortalResponse = {
  jitPortalEnabled: boolean;
  updatedAt: string;
  uninspected?: { uninspectedCount: number; totalInspectableCount: number };
  error?: string;
};

type JitPortalUpdateResponse = {
  success: boolean;
  jitPortalEnabled: boolean;
  enforcementResult?: JitPortalEnforcementResult;
  uninspectedAtDisable?: { uninspectedCount: number; totalInspectableCount: number };
  inspectionCycleStartedAt?: string;
  error?: string;
};

type FeeResponse = { items?: FeeItem[]; categories?: FeeCategoryOption[]; error?: string };
type PenaltyResponse = { penalties?: Penalties; error?: string };
type ExtensionResponse = { extensions?: RenewalExtension[]; error?: string };

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-PH", { timeZone: "Asia/Manila" });
}

function formatAmount(value: number): string {
  return `PHP ${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatExtensionPeriod(startDate: string, endDate: string): string {
  return `${new Date(startDate).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" })} - ${new Date(endDate).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" })}`;
}

function extensionStatus(extension: RenewalExtension) {
  return extension.isActive ? (
    <span className="inline-flex rounded-full border border-[var(--success)] bg-[var(--success-soft)] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--success)]">
      Enabled
    </span>
  ) : (
    <span className={`${superadminAuditPillClass} uppercase tracking-wide`}>
      Disabled
    </span>
  );
}

const EMPTY_PENALTIES: Penalties = {
  id: "",
  renewalSurchargePercent: 25,
  monthlyInterestPercent: 2,
  liquorTobaccoAddOnPercent: 25,
  powerDistributionFixedFee: 10000,
  privatePortFixedFee: 50000,
  updatedAt: "",
};

export function SuperAdminFeeSettingsManager() {
  const [flash, setFlash] = useState<Flash>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [categories, setCategories] = useState<FeeCategoryOption[]>([]);
  const [feeItems, setFeeItems] = useState<FeeItem[]>([]);
  const [penalties, setPenalties] = useState<Penalties>(EMPTY_PENALTIES);
  const [extensions, setExtensions] = useState<RenewalExtension[]>([]);
  const [jitPortalEnabled, setJitPortalEnabled] = useState(true);
  const [jitPortalUpdatedAt, setJitPortalUpdatedAt] = useState<string>("");
  const [jitUninspectedCount, setJitUninspectedCount] = useState(0);
  const [jitInspectableCount, setJitInspectableCount] = useState(0);
  const [showJitConfirm, setShowJitConfirm] = useState(false);
  const [jitConfirmValue, setJitConfirmValue] = useState(true);
  const [isJitUpdating, setIsJitUpdating] = useState(false);

  const [feeForm, setFeeForm] = useState({
    category: "",
    classification: "",
    amount: "",
  });
  const [sizeMode, setSizeMode] = useState<"DEFAULT" | "INDIVIDUAL">("DEFAULT");
  const [batchFees, setBatchFees] = useState<Record<string, string>>({});
  const [isSavingBatch, setIsSavingBatch] = useState(false);

  const [feePage, setFeePage] = useState(1);
  const [feePageSize, setFeePageSize] = useState<PaginationPageSize>(25);
  const [feeSearchQuery, setFeeSearchQuery] = useState("");
  const [showAddCategory, setShowAddCategory] = useState(false);

  const [feeHistory, setFeeHistory] = useState<FeePriceHistoryItem[]>([]);
  const [historySummary, setHistorySummary] = useState({
    totalCount: 0,
    higherBeforeCount: 0,
    lowerBeforeCount: 0,
    initialCount: 0,
    distinctCategoriesCount: 0,
  });
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState("ALL");
  const [historyMovementFilter, setHistoryMovementFilter] = useState<"ALL" | "HIGHER_BEFORE" | "LOWER_BEFORE" | "INITIAL">("ALL");
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState<PaginationPageSize>(10);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);
  const [categoryForm, setCategoryForm] = useState({
    label: "",
    key: "",
    useDefaultClassifications: true,
    useFixedFeeOnly: false,
  });

  const [penaltyForm, setPenaltyForm] = useState({
    renewalSurchargePercent: "25",
    monthlyInterestPercent: "2",
    liquorTobaccoAddOnPercent: "25",
  });

  const currentYear = new Date().getFullYear();
  const renewalYear = Math.max(2027, currentYear + 1);

  const [extensionForm, setExtensionForm] = useState({
    startDate: `${renewalYear}-01-01`,
    endDate: "",
    isActive: true,
    waiveSurcharge: true,
    waiveInterest: false,
  });

  async function loadSettings() {
    setIsLoading(true);
    setFlash(null);

    try {
      const [feeRes, penaltiesRes, extRes, jitRes, historyRes] = await Promise.all([
        fetch("/api/superadmin/settings/fees", { cache: "no-store" }),
        fetch("/api/superadmin/settings/penalties", { cache: "no-store" }),
        fetch("/api/superadmin/settings/extensions", { cache: "no-store" }),
        fetch("/api/superadmin/settings/jit-portal", { cache: "no-store" }),
        fetch("/api/superadmin/settings/fees/history?limit=250", { cache: "no-store" }),
      ]);

      const feeJson = (await feeRes.json()) as FeeResponse;
      const penaltiesJson = (await penaltiesRes.json()) as PenaltyResponse;
      const extJson = (await extRes.json()) as ExtensionResponse;
      const jitJson = (await jitRes.json()) as JitPortalResponse;

      if (historyRes.ok) {
        const histJson = (await historyRes.json()) as FeeHistoryResponse;
        setFeeHistory(histJson.history ?? []);
        if (histJson.summary) {
          setHistorySummary(histJson.summary);
        }
      }

      if (!feeRes.ok || !penaltiesRes.ok || !extRes.ok || !jitRes.ok) {
        setFlash({
          type: "danger",
          message:
            feeJson.error ?? penaltiesJson.error ?? extJson.error ?? jitJson.error ?? "Failed to load system settings.",
        });
        return;
      }

      const nextCategories = feeJson.categories ?? [];
      const nextPenalties = penaltiesJson.penalties ?? EMPTY_PENALTIES;

      setCategories(nextCategories);
      setFeeItems(feeJson.items ?? []);
      setPenalties(nextPenalties);
      setExtensions(extJson.extensions ?? []);
      setJitPortalEnabled(jitJson.jitPortalEnabled ?? true);
      setJitPortalUpdatedAt(jitJson.updatedAt ?? "");
      setJitUninspectedCount(jitJson.uninspected?.uninspectedCount ?? 0);
      setJitInspectableCount(jitJson.uninspected?.totalInspectableCount ?? 0);
      setFeeForm((prev) => {
        const nextCategory =
          prev.category && nextCategories.some((item) => item.key === prev.category)
            ? prev.category
            : nextCategories[0]?.key || "";
        const nextCategoryOption = nextCategories.find((item) => item.key === nextCategory);
        const nextClassification =
          prev.classification && nextCategoryOption?.classifications.includes(prev.classification)
            ? prev.classification
            : nextCategoryOption?.classifications[0] || "";

        return {
          ...prev,
          category: nextCategory,
          classification: nextClassification,
        };
      });
      setPenaltyForm({
        renewalSurchargePercent: String(nextPenalties.renewalSurchargePercent),
        monthlyInterestPercent: String(nextPenalties.monthlyInterestPercent),
        liquorTobaccoAddOnPercent: String(nextPenalties.liquorTobaccoAddOnPercent),
      });
    } catch {
      setFlash({ type: "danger", message: "Failed to load system settings." });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadSettings();
  }, []);

  const loadFeeHistory = useCallback(async (catFilter?: string, movFilter?: string) => {
    setIsLoadingHistory(true);
    try {
      const params = new URLSearchParams();
      const cat = catFilter !== undefined ? catFilter : historyCategoryFilter;
      const mov = movFilter !== undefined ? movFilter : historyMovementFilter;
      if (cat && cat !== "ALL") params.set("category", cat);
      if (mov && mov !== "ALL") params.set("priceMovement", mov);
      params.set("limit", "250");

      const res = await fetch(`/api/superadmin/settings/fees/history?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as FeeHistoryResponse;
        setFeeHistory(json.history ?? []);
        if (json.summary) {
          setHistorySummary(json.summary);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setIsLoadingHistory(false);
    }
  }, [historyCategoryFilter, historyMovementFilter]);

  const categoryLabelMap = useMemo(() => {
    return new Map(categories.map((item) => [item.key, item.label]));
  }, [categories]);

  const latestPriceHistoryMap = useMemo(() => {
    const map = new Map<string, FeePriceHistoryItem>();
    for (const item of feeHistory) {
      const key = `${item.category}:::${item.classification}`;
      if (!map.has(key)) {
        map.set(key, item);
      }
    }
    return map;
  }, [feeHistory]);

  const filteredHistory = useMemo(() => {
    const q = historySearchQuery.trim().toLowerCase();
    return feeHistory.filter((item) => {
      if (historyCategoryFilter !== "ALL" && item.category !== historyCategoryFilter) {
        return false;
      }
      if (historyMovementFilter === "HIGHER_BEFORE" && !item.priceWasHighBefore) {
        return false;
      }
      if (historyMovementFilter === "LOWER_BEFORE" && !item.priceWasLowBefore) {
        return false;
      }
      if (historyMovementFilter === "INITIAL" && item.priceMovement !== "INITIAL") {
        return false;
      }
      if (!q) return true;
      return (
        item.category.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.classification.toLowerCase().includes(q) ||
        item.actorName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [feeHistory, historyCategoryFilter, historyMovementFilter, historySearchQuery]);

  const historyPagination = useMemo(() => {
    const totalCount = filteredHistory.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / historyPageSize));
    const safePage = Math.min(Math.max(1, historyPage), totalPages);
    const start = (safePage - 1) * historyPageSize;
    const items = filteredHistory.slice(start, start + historyPageSize);
    return { totalCount, totalPages, page: safePage, items };
  }, [filteredHistory, historyPage, historyPageSize]);

  const selectedCategory = useMemo(() => {
    return categories.find((item) => item.key === feeForm.category) ?? null;
  }, [categories, feeForm.category]);

  const classificationOptions = selectedCategory?.classifications ?? [];

  const isFixedFeeCategory = useMemo(() => {
    return (
      classificationOptions.length === 1 &&
      classificationOptions[0] === FIXED_FEE_CLASSIFICATION
    );
  }, [classificationOptions]);

  const isDefaultSizeMode = sizeMode === "DEFAULT" && !isFixedFeeCategory;

  useEffect(() => {
    if (!selectedCategory) return;
    const next: Record<string, string> = {};
    for (const c of selectedCategory.classifications) {
      const existing = feeItems.find(
        (item) => item.category === selectedCategory.key && item.classification === c
      );
      next[c] = existing ? String(existing.amount) : "";
    }
    setBatchFees(next);
  }, [selectedCategory?.key, feeItems]);

  const filteredFeeItems = useMemo(() => {
    const query = feeSearchQuery.trim().toLowerCase();
    if (!query) return feeItems;
    return feeItems.filter((item) => {
      const categoryLabel = categoryLabelMap.get(item.category) ?? item.category;
      return [
        categoryLabel,
        item.category,
        item.classification,
        String(item.amount),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [categoryLabelMap, feeItems, feeSearchQuery]);

  const feePagination = useMemo(() => {
    const totalCount = filteredFeeItems.length;
    const totalPages = totalCount === 0 ? 1 : Math.ceil(totalCount / feePageSize);
    const page = Math.min(feePage, totalPages);
    const start = (page - 1) * feePageSize;

    return {
      items: filteredFeeItems.slice(start, start + feePageSize),
      totalCount,
      totalPages,
      page,
    };
  }, [filteredFeeItems, feePage, feePageSize]);

  useEffect(() => {
    const totalPages = feeItems.length === 0 ? 1 : Math.ceil(feeItems.length / feePageSize);
    if (feePage > totalPages) {
      setFeePage(totalPages);
    }
  }, [feeItems.length, feePage, feePageSize]);

  const summary = useMemo(() => {
    const activeCategories = new Set(feeItems.map((item) => item.category)).size;
    const activeExtension = extensions.find((item) => item.isActive) ?? null;

    return {
      activeCategories,
      renewalSurcharge: penalties.renewalSurchargePercent,
      monthlyInterest: penalties.monthlyInterestPercent,
      activeExtension: activeExtension
        ? formatExtensionPeriod(activeExtension.startDate, activeExtension.endDate)
        : "None",
    };
  }, [extensions, feeItems, penalties.monthlyInterestPercent, penalties.renewalSurchargePercent]);

  const recentUpdates = useMemo(() => {
    const rows = [
      ...feeItems.map((item) => ({
        type: "Fee Table",
        message: `${categoryLabelMap.get(item.category) ?? item.category} / ${item.classification}: ${formatAmount(item.amount)}`,
        updatedAt: item.updatedAt,
      })),
      {
        type: "Penalties",
        message: `Surcharge ${penalties.renewalSurchargePercent}% | Interest ${penalties.monthlyInterestPercent}% | Liquor/Tobacco ${penalties.liquorTobaccoAddOnPercent}%`,
        updatedAt: penalties.updatedAt || new Date(0).toISOString(),
      },
      ...extensions.map((item) => ({
        type: "Extension",
        message: `${formatExtensionPeriod(item.startDate, item.endDate)} (${item.isActive ? "Enabled" : "Disabled"})`,
        updatedAt: item.updatedAt,
      })),
    ];

    return rows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 8);
  }, [categoryLabelMap, extensions, feeItems, penalties]);

  async function saveFeeItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFlash(null);

    if (!feeForm.category) {
      setFlash({ type: "danger", message: "Business category is required." });
      return;
    }

    if (!feeForm.classification) {
      setFlash({ type: "danger", message: "Size classification is required." });
      return;
    }

    const amount = Number(feeForm.amount);
    if (Number.isNaN(amount) || amount < 0) {
      setFlash({ type: "danger", message: "Fee amount must be a non-negative number." });
      return;
    }

    try {
      const res = await fetch("/api/superadmin/settings/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: feeForm.category,
          classification: feeForm.classification,
          amount,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to save fee table entry." });
        return;
      }

      setFlash({ type: "success", message: "Fee table entry saved." });
      setFeeForm((prev) => ({
        ...prev,
        classification: selectedCategory?.classifications[0] ?? prev.classification,
        amount: "",
      }));
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to save fee table entry." });
    }
  }

  async function handleSaveAllBatch() {
    setFlash(null);

    if (!feeForm.category) {
      setFlash({ type: "danger", message: "Business category is required." });
      return;
    }

    if (classificationOptions.length === 0) {
      setFlash({ type: "danger", message: "No size classifications available for this category." });
      return;
    }

    for (const classification of classificationOptions) {
      const rawVal = batchFees[classification];
      if (rawVal === undefined || rawVal === null || rawVal.trim() === "") {
        setFlash({
          type: "danger",
          message: `Fee is required for size classification "${classification}".`,
        });
        return;
      }

      const numVal = Number(rawVal);
      if (Number.isNaN(numVal) || numVal < 0) {
        setFlash({
          type: "danger",
          message: `Invalid fee for "${classification}". Fee amount must be a non-negative number.`,
        });
        return;
      }
    }

    const items = classificationOptions.map((classification) => ({
      classification,
      amount: Number(batchFees[classification]),
    }));

    setIsSavingBatch(true);
    try {
      const res = await fetch("/api/superadmin/settings/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: feeForm.category,
          items,
        }),
      });

      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to save fee entries." });
        return;
      }

      setFlash({
        type: "success",
        message: json.message ?? "All size classification fees were saved successfully.",
      });
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to save fee entries." });
    } finally {
      setIsSavingBatch(false);
    }
  }

  async function saveCategory(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFlash(null);

    if (!categoryForm.label.trim()) {
      setFlash({ type: "danger", message: "Category label is required." });
      return;
    }

    setIsSavingCategory(true);
    try {
      const res = await fetch("/api/superadmin/settings/fees/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: categoryForm.label.trim(),
          key: categoryForm.key.trim() || undefined,
          useDefaultClassifications: !categoryForm.useFixedFeeOnly,
          useFixedFeeOnly: categoryForm.useFixedFeeOnly,
        }),
      });
      const json = (await res.json()) as CategoryResponse;
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to add business category." });
        return;
      }

      const nextCategories = json.categories ?? categories;
      setCategories(nextCategories);

      if (json.category) {
        setFeeForm((prev) => ({
          ...prev,
          category: json.category!.key,
          classification: json.category!.classifications[0] ?? "",
        }));
      }

      setCategoryForm({
        label: "",
        key: "",
        useDefaultClassifications: true,
        useFixedFeeOnly: false,
      });
      setShowAddCategory(false);
      setFlash({ type: "success", message: `Business category "${json.category?.label ?? categoryForm.label}" added.` });
    } catch {
      setFlash({ type: "danger", message: "Failed to add business category." });
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function deleteFeeItem(item: FeeItem) {
    const categoryLabel = categoryLabelMap.get(item.category) ?? item.category;
    const confirmed = window.confirm(
      `Delete fee entry "${categoryLabel} / ${item.classification}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setFlash(null);
    try {
      const res = await fetch("/api/superadmin/settings/fees", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to delete fee entry." });
        return;
      }

      setFlash({ type: "success", message: `Deleted fee entry: ${item.classification}.` });
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to delete fee entry." });
    }
  }

  async function deleteCustomCategory(category: FeeCategoryOption) {
    if (!(category.isCustom || category.key.startsWith("CUSTOM_"))) {
      setFlash({ type: "danger", message: "Built-in business categories cannot be deleted." });
      return;
    }

    const confirmed = window.confirm(
      `Delete business category "${category.label}"?\n\nThis removes it from Line of Business on applications and deletes all fee table entries for this category.`
    );
    if (!confirmed) return;

    setFlash(null);
    setIsDeletingCategory(true);
    try {
      const res = await fetch("/api/superadmin/settings/fees/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: category.key }),
      });
      const json = (await res.json()) as CategoryResponse & {
        deleted?: { label: string; deletedFeeItems: number };
      };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to delete business category." });
        return;
      }

      const nextCategories = json.categories ?? categories.filter((item) => item.key !== category.key);
      setCategories(nextCategories);
      setFeeForm((prev) => {
        if (prev.category !== category.key) return prev;
        const nextCategory = nextCategories[0]?.key ?? "";
        const nextOption = nextCategories.find((item) => item.key === nextCategory);
        return {
          ...prev,
          category: nextCategory,
          classification: nextOption?.classifications[0] ?? "",
        };
      });
      setFlash({
        type: "success",
        message: `Deleted category "${json.deleted?.label ?? category.label}" and removed it from Line of Business.`,
      });
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to delete business category." });
    } finally {
      setIsDeletingCategory(false);
    }
  }

  async function savePenalties(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFlash(null);

    const renewalSurchargePercent = Number(penaltyForm.renewalSurchargePercent);
    const monthlyInterestPercent = Number(penaltyForm.monthlyInterestPercent);
    const liquorTobaccoAddOnPercent = Number(penaltyForm.liquorTobaccoAddOnPercent);

    const all = [
      renewalSurchargePercent,
      monthlyInterestPercent,
      liquorTobaccoAddOnPercent,
    ];

    if (all.some((value) => Number.isNaN(value) || value < 0)) {
      setFlash({ type: "danger", message: "Penalty values must be non-negative." });
      return;
    }

    try {
      const res = await fetch("/api/superadmin/settings/penalties", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          renewalSurchargePercent,
          monthlyInterestPercent,
          liquorTobaccoAddOnPercent,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to save surcharge/interest settings." });
        return;
      }

      setFlash({ type: "success", message: "Surcharge and interest settings updated." });
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to save surcharge/interest settings." });
    }
  }

  async function createExtension(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFlash(null);

    const endYear =
      extensionForm.endDate && !isNaN(new Date(extensionForm.endDate).getTime())
        ? new Date(extensionForm.endDate).getFullYear()
        : renewalYear;
    const fixedStartDate = `${endYear}-01-01`;

    if (!extensionForm.endDate) {
      setFlash({ type: "danger", message: "End date is required." });
      return;
    }

    if (new Date(extensionForm.endDate) < new Date(fixedStartDate)) {
      setFlash({ type: "danger", message: `End date cannot be before January 1, ${endYear}.` });
      return;
    }

    try {
      const res = await fetch("/api/superadmin/settings/extensions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...extensionForm,
          startDate: fixedStartDate,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to create renewal extension." });
        return;
      }

      setFlash({ type: "success", message: "Renewal extension saved." });
      setExtensionForm((prev) => ({
        ...prev,
        startDate: `${renewalYear}-01-01`,
        endDate: "",
        isActive: true,
        waiveSurcharge: true,
        waiveInterest: false,
      }));
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to create renewal extension." });
    }
  }

  async function toggleExtension(item: RenewalExtension) {
    setFlash(null);
    try {
      const res = await fetch(`/api/superadmin/settings/extensions/${item.id}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to toggle extension." });
        return;
      }
      setFlash({ type: "success", message: `Extension ${item.isActive ? "disabled" : "enabled"}.` });
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to toggle extension." });
    }
  }

  const flashVariant = flash?.type === "danger" ? "danger" : flash?.type === "success" ? "success" : "info";

  async function saveJitPortalSetting() {
    setShowJitConfirm(false);
    setFlash(null);
    setIsJitUpdating(true);

    try {
      const res = await fetch("/api/superadmin/settings/jit-portal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jitPortalEnabled: jitConfirmValue }),
      });
      const json = (await res.json()) as JitPortalUpdateResponse;

      if (!res.ok) {
        setFlash({ type: "danger", message: json.error ?? "Failed to update JIT portal setting." });
        setIsJitUpdating(false);
        return;
      }

      setJitPortalEnabled(json.jitPortalEnabled);
      const disabled = !json.jitPortalEnabled;
      const uninspected = json.uninspectedAtDisable?.uninspectedCount ?? 0;
      const messageParts = [
        `JIT Portal ${json.jitPortalEnabled ? "enabled" : "disabled"}.`,
        disabled
          ? "Previous inspection markers were cleared from the active cycle."
          : "Registered and renewed permits now appear as uninspected (grey) for the new cycle.",
      ];
      if (json.enforcementResult && json.enforcementResult.casesEnforced > 0) {
        messageParts.push(
          `Enforced ${json.enforcementResult.casesEnforced} unresolved compliance case(s).`
        );
      }
      if (disabled && uninspected > 0) {
        messageParts.push(`${uninspected.toLocaleString("en-PH")} business(es) were still uninspected at disable time.`);
      }

      setFlash({ type: "success", message: messageParts.join(" ") });
      await loadSettings();
    } catch {
      setFlash({ type: "danger", message: "Failed to update JIT portal setting." });
    } finally {
      setIsJitUpdating(false);
    }
  }

  function handleJitToggle() {
    setJitConfirmValue(!jitPortalEnabled);
    if (jitPortalEnabled) {
      // Disabling - require confirmation
      setShowJitConfirm(true);
    } else {
      // Enabling - update directly
      void (async () => {
        setFlash(null);
        setIsJitUpdating(true);
        try {
          const res = await fetch("/api/superadmin/settings/jit-portal", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jitPortalEnabled: true }),
          });
          const json = (await res.json()) as JitPortalUpdateResponse;
          if (!res.ok) {
            setFlash({ type: "danger", message: json.error ?? "Failed to enable JIT portal." });
            return;
          }
          setJitPortalEnabled(true);
          setFlash({
            type: "success",
            message:
              "JIT Portal enabled. Registered and renewed permits now appear as uninspected (grey) for the new inspection cycle.",
          });
          await loadSettings();
        } catch {
          setFlash({ type: "danger", message: "Failed to enable JIT portal." });
        } finally {
          setIsJitUpdating(false);
        }
      })();
    }
  }

  function handleCategoryChange(nextCategory: string) {
    const nextCategoryOption = categories.find((item) => item.key === nextCategory);
    setFeeForm((prev) => ({
      ...prev,
      category: nextCategory,
      classification: nextCategoryOption?.classifications[0] ?? "",
    }));
  }

  return (
    <section className="ui-page-stack">
      <PageHeader
        title="System Fee Settings"
        description="Configure fee tables, renewal surcharge/interest rates, and official extension rules."
        badge={<RoleBadge roleType="VIEW_ONLY" label="Configuration Scope" />}
      />

      {flash ? <InfoBanner title={flash.message} variant={flashVariant} /> : null}

      {isLoading ? <LoadingState message="Loading fee settings…" compact /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="Active Fee Categories"
          value={summary.activeCategories.toString()}
          subtitle="Categories with active configured entries"
          tone="blue"
          action={
            <ReportRecordViewTrigger
              size="xs"
              payload={{
                title: "Active Fee Categories",
                subtitle: "System Fee Settings • Fee Table Configuration",
                badge: summary.activeCategories.toString(),
                summary: {
                  headline: `${summary.activeCategories} Active Fee Categories`,
                  narrative: `${summary.activeCategories} business fee categories currently have active configured Mayor's Permit Fee entries across built-in and custom schedules.`,
                  kpis: [
                    { label: "Active Fee Categories", value: summary.activeCategories },
                    { label: "Total Categories", value: categories.length },
                    { label: "Configured Fee Rows", value: feeItems.length },
                  ],
                },
                generalInfo: [
                  { label: "Metric", value: "Active Fee Categories" },
                  { label: "Active Count", value: String(summary.activeCategories) },
                  { label: "Module", value: "System Fee Settings" },
                ],
                details: {
                  fields: categories.map((cat) => ({
                    label: cat.label,
                    value: `${cat.classifications.length === 1 && cat.classifications[0] === FIXED_FEE_CLASSIFICATION ? "Fixed Fee" : "Asset / Worker Bracket"} (${cat.key})`,
                  })),
                },
              }}
            />
          }
        />
        <StatCard
          title="Price Movement Tracking"
          value={historySummary.totalCount.toString()}
          subtitle={`${historySummary.lowerBeforeCount} lower before • ${historySummary.higherBeforeCount} higher before`}
          tone="slate"
          action={
            <ReportRecordViewTrigger
              size="xs"
              payload={{
                title: "Fee Price Movement Tracking",
                subtitle: "System Fee Settings • Historical Price Revisions",
                badge: `${historySummary.totalCount} Revisions`,
                summary: {
                  headline: `${historySummary.totalCount} Fee Price Revisions Tracked`,
                  narrative: `Audit history tracks revisions across business categories and lines of business, recording whether the fee was high before or low before.`,
                  kpis: [
                    { label: "Total Revisions", value: historySummary.totalCount },
                    { label: "Lower Before (Increased)", value: historySummary.lowerBeforeCount },
                    { label: "Higher Before (Decreased)", value: historySummary.higherBeforeCount },
                    { label: "Initial Base Rates", value: historySummary.initialCount },
                  ],
                },
                generalInfo: [
                  { label: "Metric", value: "Price Movement Tracking" },
                  { label: "Tracked Revisions", value: String(historySummary.totalCount) },
                  { label: "Categories with Revisions", value: String(historySummary.distinctCategoriesCount) },
                  { label: "Module", value: "System Fee Settings" },
                ],
                details: {
                  fields: [
                    { label: "Rate Increases (Lower Before)", value: `${historySummary.lowerBeforeCount} revisions where price was lower before` },
                    { label: "Rate Decreases (Higher Before)", value: `${historySummary.higherBeforeCount} revisions where price was higher before` },
                    { label: "Initial Rates Configured", value: `${historySummary.initialCount} base fee configurations` },
                  ],
                },
              }}
            />
          }
        />
        <StatCard
          title="Renewal Surcharge"
          value={`${summary.renewalSurcharge.toLocaleString("en-PH")} %`}
          subtitle="Applied to late renewals"
          tone="amber"
          action={
            <ReportRecordViewTrigger
              size="xs"
              payload={{
                title: "Renewal Surcharge (%)",
                subtitle: "System Fee Settings • Surcharge & Interest Policy",
                badge: `${summary.renewalSurcharge}%`,
                summary: {
                  headline: `Renewal Surcharge: ${summary.renewalSurcharge}%`,
                  narrative: `A ${summary.renewalSurcharge}% surcharge on the Mayor's Permit Fee is applied automatically to late business permit renewals unless waived by an active renewal extension.`,
                  kpis: [
                    { label: "Renewal Surcharge", value: `${summary.renewalSurcharge}%` },
                    { label: "Monthly Interest", value: `${summary.monthlyInterest}%` },
                    { label: "Liquor / Tobacco Add-On", value: `${penaltyForm.liquorTobaccoAddOnPercent}%` },
                  ],
                },
                generalInfo: [
                  { label: "Metric", value: "Renewal Surcharge (%)" },
                  { label: "Configured Rate", value: `${summary.renewalSurcharge}%` },
                  { label: "Applies To", value: "Late permit renewals (> 12 overdue months)" },
                ],
                details: {
                  fields: [
                    { label: "Renewal Surcharge Rate", value: `${summary.renewalSurcharge}%` },
                    { label: "Monthly Interest Rate", value: `${summary.monthlyInterest}%` },
                    { label: "Liquor / Tobacco Add-On Rate", value: `${penaltyForm.liquorTobaccoAddOnPercent}%` },
                    { label: "Active Extension", value: summary.activeExtension },
                  ],
                },
              }}
            />
          }
        />
        <StatCard
          title="Monthly Interest"
          value={`${summary.monthlyInterest.toLocaleString("en-PH")} %`}
          subtitle="Applied per late month"
          tone="slate"
          action={
            <ReportRecordViewTrigger
              size="xs"
              payload={{
                title: "Monthly Interest (%)",
                subtitle: "System Fee Settings • Surcharge & Interest Policy",
                badge: `${summary.monthlyInterest}% / mo`,
                summary: {
                  headline: `Monthly Interest: ${summary.monthlyInterest}% per overdue month`,
                  narrative: `A ${summary.monthlyInterest}% monthly interest rate on the Mayor's Permit Fee is applied per overdue month on late renewals unless waived by an active renewal extension.`,
                  kpis: [
                    { label: "Monthly Interest", value: `${summary.monthlyInterest}%` },
                    { label: "Renewal Surcharge", value: `${summary.renewalSurcharge}%` },
                    { label: "Active Extension", value: summary.activeExtension },
                  ],
                },
                generalInfo: [
                  { label: "Metric", value: "Monthly Interest (%)" },
                  { label: "Configured Rate", value: `${summary.monthlyInterest}% per month` },
                  { label: "Applies To", value: "Late permit renewals (> 12 overdue months)" },
                ],
                details: {
                  fields: [
                    { label: "Monthly Interest Rate", value: `${summary.monthlyInterest}%` },
                    { label: "Renewal Surcharge Rate", value: `${summary.renewalSurcharge}%` },
                    { label: "Active Extension", value: summary.activeExtension },
                  ],
                },
              }}
            />
          }
        />
        <StatCard
          title="Active Extension"
          value={summary.activeExtension}
          subtitle="Current enabled renewal extension"
          tone="green"
          action={
            <ReportRecordViewTrigger
              size="xs"
              payload={{
                title: "Active Renewal Extension",
                subtitle: "System Fee Settings • Renewal Extension Windows",
                badge: summary.activeExtension,
                summary: {
                  headline: `Active Extension: ${summary.activeExtension}`,
                  narrative: "Current enabled renewal extension window configured for waiving late renewal surcharge and/or interest.",
                  kpis: [
                    { label: "Active Extension", value: summary.activeExtension },
                    { label: "Configured Extensions", value: extensions.length },
                  ],
                },
                generalInfo: [
                  { label: "Metric", value: "Active Renewal Extension" },
                  { label: "Current Status", value: summary.activeExtension },
                  { label: "Total Extension Windows", value: String(extensions.length) },
                ],
                details: {
                  fields:
                    extensions.length > 0
                      ? extensions.map((ext) => ({
                          label: `${ext.startDate.slice(0, 10)} to ${ext.endDate.slice(0, 10)}`,
                          value: `${ext.isActive ? "Enabled" : "Disabled"} • Waive Surcharge: ${ext.waiveSurcharge ? "Yes" : "No"} • Waive Interest: ${ext.waiveInterest ? "Yes" : "No"}`,
                        }))
                      : [{ label: "Configured Extensions", value: "None configured" }],
                },
              }}
            />
          }
        />
      </div>

      <SectionCard
        title="Fee Table Maintenance"
        description="Configure Mayor's Permit Fee entries by business category and valid classification. Fixed-fee categories such as Power and Private Port are maintained here."
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="ui-caption">
            Built-in and custom business categories can each have their own fee table entries.
          </p>
          <button
            type="button"
            className={actionButtonStyles(showAddCategory ? "secondary" : "primary", "sm")}
            onClick={() => setShowAddCategory((prev) => !prev)}
          >
            {showAddCategory ? "Hide Add Category" : "Add Category"}
          </button>
        </div>

        {showAddCategory ? (
          <form
            className={`mb-4 grid gap-3 ${superadminFormPanelClass} md:grid-cols-2`}
            onSubmit={saveCategory}
          >
            <FormField label="Category Label" required hint="Display name shown in fee settings and applicant Line of Business dropdowns.">
              <input
                aria-label="Category Label"
                value={categoryForm.label}
                onChange={(e) => setCategoryForm((prev) => ({ ...prev, label: e.target.value }))}
                className={superadminFormControlClass}
                placeholder="e.g. Food Processing"
              />
            </FormField>

            <FormField
              label="Size Mode"
              required
              hint="New categories use the standard Micro–Large size tiers, or a single fixed fee."
            >
              <select
                value={categoryForm.useFixedFeeOnly ? "FIXED" : "DEFAULT"}
                onChange={(e) => {
                  const mode = e.target.value;
                  setCategoryForm((prev) => ({
                    ...prev,
                    useFixedFeeOnly: mode === "FIXED",
                    useDefaultClassifications: mode !== "FIXED",
                  }));
                }}
                className={superadminFormControlClass}
              >
                <option value="DEFAULT">Default size tiers (Micro to Large)</option>
                <option value="FIXED">Fixed fee only</option>
              </select>
            </FormField>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                className={actionButtonStyles("primary", "sm")}
                disabled={isLoading || isSavingCategory}
              >
                {isSavingCategory ? "Saving…" : "Save Category"}
              </button>
            </div>
          </form>
        ) : null}

        <form
          className={`grid gap-3 ${superadminFormPanelClass} md:grid-cols-2 xl:grid-cols-5`}
          onSubmit={(e) => {
            if (isDefaultSizeMode) {
              e.preventDefault();
              void handleSaveAllBatch();
            } else {
              void saveFeeItem(e);
            }
          }}
        >
          <FormField label="Business Category" required>
            <select
              value={feeForm.category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={superadminFormControlClass}
            >
              {categories.length === 0 ? <option value="">No categories available</option> : null}
              {categories.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                  {item.isCustom || item.key.startsWith("CUSTOM_") ? " (Custom)" : ""}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Size Mode"
            hint={
              isFixedFeeCategory
                ? "This category uses a single fixed fee."
                : "Default Size Mode loads all size classifications to save in one form."
            }
          >
            <select
              value={isFixedFeeCategory ? "INDIVIDUAL" : sizeMode}
              disabled={isFixedFeeCategory}
              onChange={(e) => setSizeMode(e.target.value as "DEFAULT" | "INDIVIDUAL")}
              className={superadminFormControlClass}
              aria-label="Size Mode"
            >
              <option value="DEFAULT">Default Size Mode</option>
              <option value="INDIVIDUAL">Individual Classification</option>
            </select>
          </FormField>

          {isDefaultSizeMode ? (
            <div className="md:col-span-2 xl:col-span-5 mt-1 space-y-3">
              <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface-sunken)] text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-3">Size Classification</th>
                      <th className="px-4 py-3 text-right w-64">Fee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {classificationOptions.map((classification) => (
                      <tr key={classification} className="hover:bg-[var(--surface-hover)]">
                        <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                          {classification}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="relative inline-flex items-center w-full max-w-[220px] ml-auto">
                            <span className="pointer-events-none absolute left-3 text-[var(--ink-muted)] font-medium">₱</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label={`Fee for ${classification}`}
                              placeholder="0.00"
                              value={batchFees[classification] ?? ""}
                              onChange={(e) =>
                                setBatchFees((prev) => ({
                                  ...prev,
                                  [classification]: e.target.value,
                                }))
                              }
                              className={`${superadminFormControlClass} pl-7 text-right`}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="ui-caption text-[var(--ink-muted)]">
                  Enter the fee for each size classification above. All records will be saved together in a single transaction.
                </p>
                <div className="flex items-center gap-2">
                  {selectedCategory && (selectedCategory.isCustom || selectedCategory.key.startsWith("CUSTOM_")) ? (
                    <button
                      type="button"
                      className={actionButtonStyles("danger", "sm")}
                      disabled={isLoading || isDeletingCategory || isSavingBatch}
                      onClick={() => void deleteCustomCategory(selectedCategory)}
                    >
                      {isDeletingCategory ? "Deleting…" : "Delete Category"}
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    className={actionButtonStyles("primary", "sm")}
                    disabled={isLoading || isSavingBatch}
                  >
                    {isSavingBatch ? "Saving All…" : "Save All"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <FormField label="Size Classification" required hint="Only classifications supported by the selected category can be used.">
                <select
                  value={feeForm.classification}
                  onChange={(e) => setFeeForm((prev) => ({ ...prev, classification: e.target.value }))}
                  className={superadminFormControlClass}
                >
                  {classificationOptions.length === 0 ? <option value="">No classifications available</option> : null}
                  {classificationOptions.map((classification) => (
                    <option key={classification} value={classification}>{classification}</option>
                  ))}
                </select>
              </FormField>

              <FormField label="Fee Amount" required>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  aria-label="Fee Amount"
                  value={feeForm.amount}
                  onChange={(e) => setFeeForm((prev) => ({ ...prev, amount: e.target.value }))}
                  className={superadminFormControlClass}
                />
              </FormField>

              <div className="flex flex-wrap items-end gap-2 xl:col-span-1">
                <button type="submit" className={actionButtonStyles("primary", "sm")} disabled={isLoading}>
                  Save Fee Entry
                </button>
                {selectedCategory && (selectedCategory.isCustom || selectedCategory.key.startsWith("CUSTOM_")) ? (
                  <button
                    type="button"
                    className={actionButtonStyles("danger", "sm")}
                    disabled={isLoading || isDeletingCategory}
                    onClick={() => void deleteCustomCategory(selectedCategory)}
                  >
                    {isDeletingCategory ? "Deleting…" : "Delete Category"}
                  </button>
                ) : null}
              </div>
            </>
          )}
        </form>

        <div className="mt-4">
          <div className="mb-3 flex items-center gap-2">
            <input
              type="search"
              value={feeSearchQuery}
              onChange={(event) => {
                setFeeSearchQuery(event.target.value);
                setFeePage(1);
              }}
              placeholder="Search fee entries by category, line of business, classification, or amount…"
              aria-label="Search configured fee table entries"
              className={`flex-1 ${superadminFormControlClass}`}
            />
            {feeSearchQuery.trim() ? (
              <button
                type="button"
                onClick={() => {
                  setFeeSearchQuery("");
                  setFeePage(1);
                }}
                className={actionButtonStyles("secondary", "sm")}
              >
                Clear
              </button>
            ) : null}
          </div>
          <ResponsiveDataTable
            title="Configured Fee Table Entries"
            description={
              isLoading
                ? "Loading configured entries..."
                : `${feePagination.totalCount} fee table entries`
            }
            switchAt="xl"
            table={
              filteredFeeItems.length === 0 && !isLoading ? (
                <div className="p-5">
                  <EmptyState
                    title={feeItems.length === 0 ? "No fee configuration entries yet" : "No matching fee entries"}
                    description={
                      feeItems.length === 0
                        ? "Add entries to override hardcoded fee defaults."
                        : "Try adjusting or clearing your search query."
                    }
                  />
                </div>
              ) : (
                <table className={superadminTableClass}>
                  <thead>
                    <tr>
                      <th className="px-4 py-3.5 font-semibold">Category</th>
                      <th className="px-4 py-3.5 font-semibold">Classification</th>
                      <th className="px-4 py-3.5 font-semibold">Amount</th>
                      <th className="px-4 py-3.5 font-semibold">Price Movement / History</th>
                      <th className="px-4 py-3.5 font-semibold">Updated At</th>
                      <th className="px-4 py-3.5 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feePagination.items.map((item) => {
                      const hist = latestPriceHistoryMap.get(`${item.category}:::${item.classification}`);
                      return (
                        <tr key={item.id} className="align-top">
                          <td className="px-4 py-3.5 font-medium text-[var(--foreground)]">
                            <div>{categoryLabelMap.get(item.category) ?? item.category}</div>
                            <div className="text-[11px] font-mono text-[var(--ink-muted)]">{item.category}</div>
                          </td>
                          <td className="px-4 py-3.5 text-[var(--ink-muted)]">{item.classification}</td>
                          <td className="px-4 py-3.5 font-semibold text-[var(--foreground)]">{formatAmount(item.amount)}</td>
                          <td className="px-4 py-3.5">
                            {hist ? (
                              <div className="flex flex-col gap-0.5">
                                {hist.priceWasLowBefore ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                    <span>▲ Lower Before</span>
                                    <span className="text-[10px] opacity-80">(was {formatAmount(hist.previousAmount!)})</span>
                                  </span>
                                ) : hist.priceWasHighBefore ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
                                    <span>▼ Higher Before</span>
                                    <span className="text-[10px] opacity-80">(was {formatAmount(hist.previousAmount!)})</span>
                                  </span>
                                ) : hist.priceMovement === "DELETED" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                                    ✕ Deleted
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    ● Initial Rate
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-[var(--ink-muted)]">Current</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-[var(--ink-muted)]">{formatDate(item.updatedAt)}</td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                className={actionButtonStyles("secondary", "sm")}
                                onClick={() => {
                                  setHistoryCategoryFilter(item.category);
                                  setHistoryPage(1);
                                  document.getElementById("fee-history-section")?.scrollIntoView({ behavior: "smooth" });
                                }}
                              >
                                History
                              </button>
                              <button
                                type="button"
                                className={actionButtonStyles("danger", "sm")}
                                onClick={() => void deleteFeeItem(item)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )
            }
            mobile={
              filteredFeeItems.length === 0 && !isLoading ? (
                <div className="p-5">
                  <EmptyState
                    title={feeItems.length === 0 ? "No fee configuration entries yet" : "No matching fee entries"}
                    description={
                      feeItems.length === 0
                        ? "Add entries to override hardcoded fee defaults."
                        : "Try adjusting or clearing your search query."
                    }
                  />
                </div>
              ) : (
                <div className="space-y-3 p-4">
                  {feePagination.items.map((item) => {
                    const hist = latestPriceHistoryMap.get(`${item.category}:::${item.classification}`);
                    return (
                      <article key={item.id} className="app-surface p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[var(--foreground)]">{categoryLabelMap.get(item.category) ?? item.category}</p>
                            <p className="ui-caption">{item.classification}</p>
                          </div>
                          {hist?.priceWasLowBefore ? (
                            <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                              ▲ Lower Before
                            </span>
                          ) : hist?.priceWasHighBefore ? (
                            <span className="rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
                              ▼ Higher Before
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{formatAmount(item.amount)}</p>
                        {hist?.previousAmount !== null && hist?.previousAmount !== undefined ? (
                          <p className="text-xs text-[var(--ink-muted)]">
                            Previous: {formatAmount(hist.previousAmount)} ({hist.priceWasLowBefore ? "Price was lower before" : "Price was higher before"})
                          </p>
                        ) : null}
                        <p className="mt-1 ui-caption">Updated: {formatDate(item.updatedAt)}</p>
                        <div className="mt-3 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            className={actionButtonStyles("secondary", "sm")}
                            onClick={() => {
                              setHistoryCategoryFilter(item.category);
                              setHistoryPage(1);
                              document.getElementById("fee-history-section")?.scrollIntoView({ behavior: "smooth" });
                            }}
                          >
                            History
                          </button>
                          <button
                            type="button"
                            className={actionButtonStyles("danger", "sm")}
                            onClick={() => void deleteFeeItem(item)}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            }
          />

          {feeItems.length > 0 ? (
            <PaginationControls
              basePath="/superadmin/settings"
              queryParams={{}}
              mode="client"
              isLoading={isLoading}
              page={feePagination.page}
              pageSize={feePageSize}
              totalCount={feePagination.totalCount}
              totalPages={feePagination.totalPages}
              recordLabel="fee entries"
              onPageChange={setFeePage}
              onPageSizeChange={(nextSize) => {
                setFeePageSize(nextSize);
                setFeePage(1);
              }}
            />
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Fee Price Movement & Modification History"
        description="Historical price adjustments per category and line of business, recording whether the price was high before or low before."
      >
        <div id="fee-history-section" className="space-y-4">
          {/* Quick Metric Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Total Revisions</p>
              <p className="mt-1 text-xl font-bold text-[var(--foreground)]">{historySummary.totalCount}</p>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">Across {historySummary.distinctCategoriesCount} categories</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">Lower Before</p>
              <p className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-200">▲ {historySummary.lowerBeforeCount}</p>
              <p className="mt-0.5 text-xs text-amber-700/80 dark:text-amber-400">Price was increased (was lower before)</p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/50 dark:bg-blue-950/30">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-800 dark:text-blue-300">Higher Before</p>
              <p className="mt-1 text-xl font-bold text-blue-800 dark:text-blue-200">▼ {historySummary.higherBeforeCount}</p>
              <p className="mt-0.5 text-xs text-blue-700/80 dark:text-blue-400">Price was decreased (was higher before)</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Initial Configurations</p>
              <p className="mt-1 text-xl font-bold text-[var(--foreground)]">● {historySummary.initialCount}</p>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">Base fee establishments</p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="history-cat-filter" className="text-xs font-semibold text-[var(--ink-muted)]">
                Category:
              </label>
              <select
                id="history-cat-filter"
                value={historyCategoryFilter}
                onChange={(e) => {
                  setHistoryCategoryFilter(e.target.value);
                  setHistoryPage(1);
                }}
                className={`text-sm ${superadminFormControlClass}`}
              >
                <option value="ALL">All Categories / Lines of Business ({categories.length})</option>
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label} {c.isCustom ? "(Custom)" : ""}
                  </option>
                ))}
              </select>

              <label htmlFor="history-mov-filter" className="ml-2 text-xs font-semibold text-[var(--ink-muted)]">
                Movement:
              </label>
              <select
                id="history-mov-filter"
                value={historyMovementFilter}
                onChange={(e) => {
                  setHistoryMovementFilter(e.target.value as any);
                  setHistoryPage(1);
                }}
                className={`text-sm ${superadminFormControlClass}`}
              >
                <option value="ALL">All Movements ({historySummary.totalCount})</option>
                <option value="LOWER_BEFORE">▲ Lower Before ({historySummary.lowerBeforeCount})</option>
                <option value="HIGHER_BEFORE">▼ Higher Before ({historySummary.higherBeforeCount})</option>
                <option value="INITIAL">● Initial Base Rates ({historySummary.initialCount})</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                value={historySearchQuery}
                onChange={(e) => {
                  setHistorySearchQuery(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Search history by category, classification, actor…"
                className={`flex-1 text-sm ${superadminFormControlClass}`}
              />
              <button
                type="button"
                onClick={() => void loadFeeHistory()}
                disabled={isLoadingHistory}
                className={actionButtonStyles("secondary", "sm")}
              >
                {isLoadingHistory ? "Refreshing…" : "Refresh History"}
              </button>
            </div>
          </div>

          {/* Table / Mobile Cards */}
          <ResponsiveDataTable
            title="Historical Fee Price Revisions"
            description={
              isLoadingHistory
                ? "Loading history..."
                : `${historyPagination.totalCount} price revision records`
            }
            switchAt="xl"
            table={
              filteredHistory.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No fee history found"
                    description={
                      feeHistory.length === 0
                        ? "Fee modifications and price adjustments will be tracked and displayed here."
                        : "No price records match the selected category or filter."
                    }
                  />
                </div>
              ) : (
                <table className={superadminTableClass}>
                  <thead>
                    <tr>
                      <th className="px-4 py-3.5 font-semibold">Category / Line of Business</th>
                      <th className="px-4 py-3.5 font-semibold">Classification</th>
                      <th className="px-4 py-3.5 font-semibold">Previous Price</th>
                      <th className="px-4 py-3.5 font-semibold">New Price</th>
                      <th className="px-4 py-3.5 font-semibold">Historical Status</th>
                      <th className="px-4 py-3.5 font-semibold">Difference</th>
                      <th className="px-4 py-3.5 font-semibold">Modified By</th>
                      <th className="px-4 py-3.5 font-semibold">Date & Time</th>
                      <th className="px-4 py-3.5 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyPagination.items.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="px-4 py-3.5 font-medium text-[var(--foreground)]">
                          <div>{item.categoryLabel}</div>
                          <div className="text-[11px] font-mono text-[var(--ink-muted)]">{item.category}</div>
                        </td>
                        <td className="px-4 py-3.5 text-[var(--ink-muted)]">{item.classification}</td>
                        <td className="px-4 py-3.5 text-[var(--ink-muted)]">
                          {item.previousAmount !== null ? formatAmount(item.previousAmount) : <span className="italic text-xs">None</span>}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[var(--foreground)]">
                          {formatAmount(item.newAmount)}
                        </td>
                        <td className="px-4 py-3.5">
                          {item.priceWasLowBefore ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                              ▲ Lower Before
                            </span>
                          ) : item.priceWasHighBefore ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
                              ▼ Higher Before
                            </span>
                          ) : item.priceMovement === "DELETED" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                              ✕ Deleted
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              ● Initial Rate
                            </span>
                          )}
                          <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                            {item.priceWasLowBefore
                              ? "Price was lower before"
                              : item.priceWasHighBefore
                              ? "Price was higher before"
                              : item.priceMovement === "DELETED"
                              ? "Entry deleted"
                              : "Initial base rate"}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          {item.difference !== 0 ? (
                            <div className={`text-xs font-semibold ${item.difference > 0 ? "text-amber-700 dark:text-amber-300" : "text-blue-700 dark:text-blue-300"}`}>
                              {item.difference > 0 ? "+" : ""}{formatAmount(item.difference)}
                              {item.percentChange !== null ? (
                                <span className="ml-1 text-[11px] font-normal opacity-80">
                                  ({item.percentChange > 0 ? "+" : ""}{item.percentChange}%)
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--ink-muted)]">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-medium text-[var(--foreground)]">{item.actorName}</div>
                          <div className="text-[11px] text-[var(--ink-muted)]">{item.actorRole}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[var(--ink-muted)]">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <ReportRecordViewTrigger
                            size="xs"
                            payload={{
                              title: `Price History • ${item.categoryLabel}`,
                              subtitle: `${item.classification} • ${
                                item.priceWasHighBefore
                                  ? "Price was Higher Before"
                                  : item.priceWasLowBefore
                                  ? "Price was Lower Before"
                                  : "Initial Rate"
                              }`,
                              badge: item.priceWasHighBefore
                                ? "Higher Before"
                                : item.priceWasLowBefore
                                ? "Lower Before"
                                : "Initial",
                              summary: {
                                headline: `${item.categoryLabel} (${item.classification})`,
                                narrative: item.description,
                                kpis: [
                                  { label: "New Price", value: formatAmount(item.newAmount) },
                                  {
                                    label: "Previous Price",
                                    value: item.previousAmount !== null ? formatAmount(item.previousAmount) : "None",
                                  },
                                  {
                                    label: "Movement",
                                    value: item.priceWasHighBefore
                                      ? "Higher Before (Decreased)"
                                      : item.priceWasLowBefore
                                      ? "Lower Before (Increased)"
                                      : "Initial Base",
                                  },
                                ],
                              },
                              generalInfo: [
                                { label: "Business Category", value: item.categoryLabel },
                                { label: "Category Key", value: item.category },
                                { label: "Size Classification", value: item.classification },
                                { label: "Modified By", value: `${item.actorName} (${item.actorRole})` },
                                { label: "Date & Time", value: formatDate(item.createdAt) },
                              ],
                              details: {
                                fields: [
                                  {
                                    label: "Previous Price (Before)",
                                    value: item.previousAmount !== null ? formatAmount(item.previousAmount) : "N/A",
                                  },
                                  { label: "New Price (After)", value: formatAmount(item.newAmount) },
                                  {
                                    label: "Price Difference",
                                    value:
                                      item.difference !== 0
                                        ? `${item.difference > 0 ? "+" : ""}${formatAmount(item.difference)}`
                                        : "None",
                                  },
                                  {
                                    label: "Percentage Change",
                                    value: item.percentChange !== null ? `${item.percentChange > 0 ? "+" : ""}${item.percentChange}%` : "N/A",
                                  },
                                  {
                                    label: "Historical Price Movement",
                                    value: item.priceWasHighBefore
                                      ? "Price was Higher Before (Rate Decreased)"
                                      : item.priceWasLowBefore
                                      ? "Price was Lower Before (Rate Increased)"
                                      : "Initial Base Rate Setup",
                                  },
                                ],
                              },
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            }
            mobile={
              filteredHistory.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No fee history found"
                    description="Fee modifications will appear here."
                  />
                </div>
              ) : (
                <div className="space-y-3 p-4">
                  {historyPagination.items.map((item) => (
                    <article key={item.id} className="app-surface p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--foreground)]">{item.categoryLabel}</p>
                          <p className="ui-caption">{item.classification}</p>
                        </div>
                        {item.priceWasLowBefore ? (
                          <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                            ▲ Lower Before
                          </span>
                        ) : item.priceWasHighBefore ? (
                          <span className="rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
                            ▼ Higher Before
                          </span>
                        ) : (
                          <span className="rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            ● Initial
                          </span>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[var(--ink-muted)]">Previous: </span>
                          <span>{item.previousAmount !== null ? formatAmount(item.previousAmount) : "None"}</span>
                        </div>
                        <div>
                          <span className="text-[var(--ink-muted)]">New: </span>
                          <span className="font-semibold text-[var(--foreground)]">{formatAmount(item.newAmount)}</span>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-[var(--ink-muted)]">
                        {item.actorName} • {formatDate(item.createdAt)}
                      </p>
                      <div className="mt-3 flex justify-end">
                        <ReportRecordViewTrigger
                          size="xs"
                          payload={{
                            title: `Price History • ${item.categoryLabel}`,
                            subtitle: `${item.classification}`,
                            badge: item.priceWasHighBefore ? "Higher Before" : item.priceWasLowBefore ? "Lower Before" : "Initial",
                            summary: {
                              headline: `${item.categoryLabel} (${item.classification})`,
                              narrative: item.description,
                              kpis: [
                                { label: "New Price", value: formatAmount(item.newAmount) },
                                { label: "Previous Price", value: item.previousAmount !== null ? formatAmount(item.previousAmount) : "None" },
                              ],
                            },
                            generalInfo: [
                              { label: "Category", value: item.categoryLabel },
                              { label: "Classification", value: item.classification },
                              { label: "Modified By", value: `${item.actorName} (${item.actorRole})` },
                              { label: "Date & Time", value: formatDate(item.createdAt) },
                            ],
                            details: {
                              fields: [
                                { label: "Previous Price", value: item.previousAmount !== null ? formatAmount(item.previousAmount) : "None" },
                                { label: "New Price", value: formatAmount(item.newAmount) },
                                { label: "Difference", value: item.difference !== 0 ? formatAmount(item.difference) : "None" },
                              ],
                            },
                          }}
                        />
                      </div>
                    </article>
                  ))}
                </div>
              )
            }
          />

          {filteredHistory.length > 0 ? (
            <PaginationControls
              basePath="/superadmin/settings"
              queryParams={{}}
              mode="client"
              isLoading={isLoadingHistory}
              page={historyPagination.page}
              pageSize={historyPageSize}
              totalCount={historyPagination.totalCount}
              totalPages={historyPagination.totalPages}
              recordLabel="price revision records"
              onPageChange={setHistoryPage}
              onPageSizeChange={(nextSize) => {
                setHistoryPageSize(nextSize);
                setHistoryPage(1);
              }}
            />
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Surcharge and Interest Settings"
        description="Configure renewal surcharge, monthly interest, and liquor/tobacco add-on percentages. Fixed-fee category amounts are maintained in the fee table above."
      >
        <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" onSubmit={savePenalties}>
          <FormField label="Renewal Late Surcharge (%)" required>
            <input
              type="number"
              min={0}
              step="0.01"
              aria-label="Renewal Late Surcharge (%)"
              value={penaltyForm.renewalSurchargePercent}
              onChange={(e) => setPenaltyForm((prev) => ({ ...prev, renewalSurchargePercent: e.target.value }))}
              className={superadminFormControlClass}
            />
          </FormField>

          <FormField label="Monthly Interest (%)" required>
            <input
              type="number"
              min={0}
              step="0.01"
              aria-label="Monthly Interest (%)"
              value={penaltyForm.monthlyInterestPercent}
              onChange={(e) => setPenaltyForm((prev) => ({ ...prev, monthlyInterestPercent: e.target.value }))}
              className={superadminFormControlClass}
            />
          </FormField>

          <FormField label="Liquor/Tobacco Add-on (%)" required>
            <input
              type="number"
              min={0}
              step="0.01"
              aria-label="Liquor/Tobacco Add-on (%)"
              value={penaltyForm.liquorTobaccoAddOnPercent}
              onChange={(e) => setPenaltyForm((prev) => ({ ...prev, liquorTobaccoAddOnPercent: e.target.value }))}
              className={superadminFormControlClass}
            />
          </FormField>

          <div className="md:col-span-2 xl:col-span-3 flex justify-end">
            <button type="submit" className={actionButtonStyles("primary", "sm")} disabled={isLoading}>
              Save Surcharge Settings
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Renewal Extension Settings"
        description="Create, enable, and disable extension periods with surcharge/interest waiver rules."
      >
        <form className={`grid gap-3 ${superadminFormPanelClass} md:grid-cols-2 xl:grid-cols-3`} onSubmit={createExtension}>
          <FormField label="Start Date" required hint="Fixed to January 1 for the renewal season.">
            <input
              type="text"
              aria-label="Start Date"
              value={`January 1, ${
                extensionForm.endDate && !isNaN(new Date(extensionForm.endDate).getTime())
                  ? new Date(extensionForm.endDate).getFullYear()
                  : renewalYear
              }`}
              readOnly
              className={`${superadminFormControlClass} opacity-80 cursor-not-allowed bg-[var(--surface-sunken)] font-medium`}
            />
          </FormField>

          <FormField label="End Date" required>
            <input
              type="date"
              aria-label="End Date"
              value={extensionForm.endDate}
              min={`${
                extensionForm.endDate && !isNaN(new Date(extensionForm.endDate).getTime())
                  ? new Date(extensionForm.endDate).getFullYear()
                  : renewalYear
              }-01-01`}
              onChange={(e) => {
                const nextEndDate = e.target.value;
                const endYear =
                  nextEndDate && !isNaN(new Date(nextEndDate).getTime())
                    ? new Date(nextEndDate).getFullYear()
                    : renewalYear;
                setExtensionForm((prev) => ({
                  ...prev,
                  endDate: nextEndDate,
                  startDate: `${endYear}-01-01`,
                }));
              }}
              className={superadminFormControlClass}
            />
          </FormField>

          <FormField label="Waive Surcharge During Extension" required>
            <select
              value={extensionForm.waiveSurcharge ? "YES" : "NO"}
              onChange={(e) => setExtensionForm((prev) => ({ ...prev, waiveSurcharge: e.target.value === "YES" }))}
              className={superadminFormControlClass}
            >
              <option value="YES">Yes</option>
              <option value="NO">No</option>
            </select>
          </FormField>

          <FormField label="Waive Interest During Extension" required>
            <select
              value={extensionForm.waiveInterest ? "YES" : "NO"}
              onChange={(e) => setExtensionForm((prev) => ({ ...prev, waiveInterest: e.target.value === "YES" }))}
              className={superadminFormControlClass}
            >
              <option value="YES">Yes</option>
              <option value="NO">No</option>
            </select>
          </FormField>

          <FormField label="Enabled Status" required>
            <select
              value={extensionForm.isActive ? "ENABLED" : "DISABLED"}
              onChange={(e) => setExtensionForm((prev) => ({ ...prev, isActive: e.target.value === "ENABLED" }))}
              className={superadminFormControlClass}
            >
              <option value="ENABLED">Enabled</option>
              <option value="DISABLED">Disabled</option>
            </select>
          </FormField>

          <div className="md:col-span-2 xl:col-span-3 flex justify-end">
            <button type="submit" className={actionButtonStyles("primary", "sm")} disabled={isLoading}>
              Save Extension
            </button>
          </div>
        </form>

        <div className="mt-4">
          <ResponsiveDataTable
            title="Configured Renewal Extensions"
            description={extensions.length === 0 ? "No extensions configured yet." : `${extensions.length} extensions configured`} 
            switchAt="xl"
            table={
              extensions.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="No renewal extensions yet" description="Create extension windows for special renewal periods." />
                </div>
              ) : (
                <table className={superadminTableClass}>
                  <thead>
                    <tr>
                      <th className="px-4 py-3.5 font-semibold">Period</th>
                      <th className="px-4 py-3.5 font-semibold">Waive Surcharge</th>
                      <th className="px-4 py-3.5 font-semibold">Waive Interest</th>
                      <th className="px-4 py-3.5 font-semibold">Status</th>
                      <th className="px-4 py-3.5 font-semibold">Updated</th>
                      <th className="px-4 py-3.5 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extensions.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="px-4 py-3.5 font-medium text-[var(--foreground)]">
                          {formatExtensionPeriod(item.startDate, item.endDate)}
                        </td>
                        <td className="px-4 py-3.5 text-[var(--ink-muted)]">{item.waiveSurcharge ? "Yes" : "No"}</td>
                        <td className="px-4 py-3.5 text-[var(--ink-muted)]">{item.waiveInterest ? "Yes" : "No"}</td>
                        <td className="px-4 py-3.5">{extensionStatus(item)}</td>
                        <td className="px-4 py-3.5 text-[var(--ink-muted)]">{formatDate(item.updatedAt)}</td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => void toggleExtension(item)}
                            className={actionButtonStyles(item.isActive ? "warning" : "secondary", "sm")}
                          >
                            {item.isActive ? "Disable" : "Enable"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            }
            mobile={
              extensions.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="No renewal extensions yet" description="Create extension windows for special renewal periods." />
                </div>
              ) : (
                <div className="space-y-3 p-4">
                  {extensions.map((item) => (
                    <article key={item.id} className="app-surface p-4">
                      <p className="text-sm font-semibold text-[var(--foreground)]">
                        {formatExtensionPeriod(item.startDate, item.endDate)}
                      </p>
                      <p className="mt-1 ui-caption">Waive Surcharge: {item.waiveSurcharge ? "Yes" : "No"}</p>
                      <p className="ui-caption">Waive Interest: {item.waiveInterest ? "Yes" : "No"}</p>
                      <p className="mt-1 ui-caption">Updated: {formatDate(item.updatedAt)}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        {extensionStatus(item)}
                        <button
                          type="button"
                          onClick={() => void toggleExtension(item)}
                          className={actionButtonStyles(item.isActive ? "warning" : "secondary", "sm")}
                        >
                          {item.isActive ? "Disable" : "Enable"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )
            }
          />
        </div>
      </SectionCard>

      <SectionCard title="Recent Configuration Updates" description="Latest changes across fee table, penalties, and extension settings.">
        {recentUpdates.length === 0 ? (
          <EmptyState title="No configuration updates yet" description="Saved settings will appear here." />
        ) : (
          <div className="space-y-2">
            {recentUpdates.map((item, index) => (
              <div key={`${item.type}-${index}-${item.updatedAt}`} className={superadminPanelClass}>
                <p className="font-semibold text-[var(--foreground)]">{item.type}</p>
                <p className="mt-1">{item.message}</p>
                <p className="mt-1 ui-caption">{formatDate(item.updatedAt)}</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="JIT Portal Access Control"
        description="Enable or disable the JIT Portal system-wide. Disabling clears previous inspection markers from the active cycle and enforces unresolved government-agency compliance cases. Re-enabling starts a fresh cycle so registered and renewed permits show as grey (uninspected) again."
      >
        <div className={superadminFormPanelClass}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-[var(--foreground)]">JIT Portal Status</p>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                {jitPortalEnabled ? (
                  <span className="inline-flex rounded-full border border-[var(--success)] bg-[var(--success-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--success)]">
                    Enabled
                  </span>
                ) : (
                  <span className="inline-flex rounded-full border border-[var(--danger)] bg-[var(--danger-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--danger)]">
                    Disabled
                  </span>
                )}
              </p>
              {jitPortalEnabled ? (
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  Uninspected permitted businesses:{" "}
                  <strong className="text-[var(--foreground)]">
                    {jitUninspectedCount.toLocaleString("en-PH")}
                  </strong>{" "}
                  of {jitInspectableCount.toLocaleString("en-PH")}
                </p>
              ) : null}
              {jitPortalUpdatedAt && <p className="mt-2 ui-caption">Last updated: {formatDate(jitPortalUpdatedAt)}</p>}
            </div>
            <button
              type="button"
              onClick={handleJitToggle}
              disabled={isJitUpdating}
              className={actionButtonStyles(jitPortalEnabled ? "warning" : "primary", "sm")}
            >
              {jitPortalEnabled ? "Disable Portal" : "Enable Portal"}
            </button>
          </div>

          {showJitConfirm && (
            <div className="mt-4 rounded-xl border-2 border-[var(--danger)] bg-[var(--danger-soft)] p-4">
              <p className="font-semibold text-[var(--danger)]">
                {jitUninspectedCount > 0
                  ? "Are you sure to disable it? There are businesses not inspected."
                  : "Disable JIT Portal?"}
              </p>
              <p className="mt-2 text-sm text-[var(--danger)]">
                {jitUninspectedCount > 0 ? (
                  <>
                    <strong>{jitUninspectedCount.toLocaleString("en-PH")}</strong> of{" "}
                    {jitInspectableCount.toLocaleString("en-PH")} registered/renewed permitted businesses still have no
                    inspection in the current cycle.{" "}
                  </>
                ) : null}
                Disabling will prevent JIT users from accessing inspection features, clear previous inspected markers from
                the active map cycle, and mark unresolved government-agency-related flagged cases as expired/unsettled.
                Re-enabling later will show registered and renewed permits as grey (uninspected) again.
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={saveJitPortalSetting}
                  disabled={isJitUpdating}
                  className={actionButtonStyles("danger", "sm")}
                >
                  {isJitUpdating ? "Processing..." : "Confirm Disable"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJitConfirm(false)}
                  disabled={isJitUpdating}
                  className={actionButtonStyles("secondary", "sm")}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </SectionCard>
    </section>
  );
}
