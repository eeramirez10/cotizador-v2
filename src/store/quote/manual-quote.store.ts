import { legacyQuoteValidityDate } from "../../modules/quotes/utils/quote-validity";
import { applyExtractedCustomerReference } from "../../modules/quotes/utils/customer-reference";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "../../interfaces/user.interface";
import type { Client } from "../../modules/clients/types/client.types";
import type { ErpProduct, ErpProductCurrency } from "../../modules/products/types/erp-product.types";
import type {
  ExtractedQuoteItem,
  ExtractedQuotedExcelItem,
} from "../../modules/quote-extraction/types/quote-extraction-job.types";
import type { LocalProductBatchResultItem, LocalProductErpLink } from "../../modules/products/services/local-products.service";
import { convertQuoteAmount } from "../../modules/quotes/utils/quote-currency";
import { getQuoteItemEffectiveCost } from "../../modules/quotes/utils/quote-fulfillment";
import { getQuoteItemReviewIssues } from "../../modules/quotes/utils/quote-item-review";
import { normalizeMeasurementUnit } from "../../modules/products/constants/measurement-units";
import { canRemoveQuoteItems, removeQuoteItems } from "../../modules/quotes/utils/quote-item-selection";
import { canUnlinkQuoteErpProduct, clearQuoteErpLink } from "../../modules/quotes/utils/quote-erp-link";

export type QuoteCurrency = "MXN" | "USD";
export type SellerCostSource = "ERP_COST" | "SELLER_SUPPLIER_QUOTE" | "PRICE_LIST" | "ESTIMATED";
export type QuoteCaptureMethod = "SYSTEM" | "EXCEL_IMPORT";
export type QuoteStatus = "BORRADOR" | "PENDIENTE" | "PENDIENTE_APROBACION" | "CAMBIOS_SOLICITADOS" | "COTIZADA" | "APROBADA" | "RECHAZADA" | "CANCELADA" | "REEMPLAZADA";
export type QuoteSourceChannel =
  | "UNSPECIFIED"
  | "EMAIL"
  | "PHONE"
  | "WHATSAPP"
  | "AI_ASSISTANT"
  | "IN_PERSON"
  | "OTHER";

export interface QuoteProvider {
  id: string;
  fullName: string;
  branchName: string;
  branchCode: string;
}

export interface ManualQuoteItem {
  id: string;
  localProductId: string | null;
  erpCode: string;
  ean: string;
  customerDescription: string;
  customerDescriptionOriginal: string;
  customerDescriptionEditedAt?: string | null;
  customerDescriptionEditedByUser?: { id: string; firstName: string; lastName: string } | null;
  customerUnit: string;
  erpDescription: string;
  unit: string;
  qty: number;
  stock: number;
  deliveryTime: string;
  itemComment: string;
  sellerSupplierId: string | null;
  sellerSupplierName: string;
  sellerQuotedUnitCost: number | null;
  sellerCostSource?: SellerCostSource | null;
  sellerQuotedCurrency: QuoteCurrency;
  sellerQuotedExchangeRate: number | null;
  sellerQuotedBrand: string;
  sellerSupplierDescription: string;
  sellerSupplierProductCode?: string;
  sellerSupplierOrigin: string;
  sellerSupplierQuoteValidUntil: string;
  sellerSupplierQuoteReference: string;
  sellerSupplierQuoteNotes: string;
  sellerOriginRestrictions: string[];
  sellerDeliveryState: string;
  sellerSupplierDeliveryTime: string;
  purchaseStandard: string;
  purchaseDiameter: string;
  purchaseThickness: string;
  purchaseBore: string;
  technicalFamily: string;
  technicalAttributes: Record<string, string>;
  costUsd: number;
  costCurrency: ErpProductCurrency;
  erpSaleCurrency: ErpProductCurrency | null;
  marginPct: number;
  effectiveCostAtQuote?: number;
  isBelowEffectiveCost?: boolean;
  effectiveCostVariance?: number;
  effectiveCostVariancePct?: number;
  effectiveCostEvaluatedAt?: string | null;
  effectiveCostEvaluatedByUser?: { id: string; firstName: string; lastName: string } | null;
  manualUnitPrice?: number;
  sourceCurrency?: QuoteCurrency;
  sourceUnitPrice?: number;
  sourceSubtotal?: number;
  unitPrice: number;
  subtotal: number;
  sourceRequiresReview: boolean;
  importedFromExcel?: boolean;
  requiresReview: boolean;
}

export type ProcurementPrequoteData = Pick<
  ManualQuoteItem,
  | "sellerSupplierId"
  | "sellerSupplierName"
  | "sellerQuotedUnitCost"
  | "sellerQuotedCurrency"
  | "sellerQuotedExchangeRate"
  | "sellerQuotedBrand"
  | "sellerSupplierDescription"
  | "sellerSupplierOrigin"
  | "sellerSupplierQuoteValidUntil"
  | "sellerSupplierQuoteReference"
  | "sellerSupplierProductCode"
  | "sellerSupplierQuoteNotes"
  | "sellerOriginRestrictions"
  | "sellerDeliveryState"
  | "sellerSupplierDeliveryTime"
  | "purchaseStandard"
  | "purchaseDiameter"
  | "purchaseThickness"
  | "purchaseBore"
  | "technicalFamily"
  | "technicalAttributes"
> & {
  sellerCostSource: SellerCostSource;
};

export interface ProcurementPrequoteUpdate {
  itemId: string;
  data: ProcurementPrequoteData;
}

type EmptyProcurementPrequoteData = Omit<ProcurementPrequoteData, "sellerCostSource"> & {
  sellerCostSource: SellerCostSource | null;
};

type SavedQuoteValidity = { validUntil: string; captureMethod: QuoteCaptureMethod; originalQuoteDate: string };

export interface ManualQuoteDraft {
  customerReference: string;
  detectedCustomerReference: string | null;
  id: string;
  savedQuoteId: string | null;
  status: QuoteStatus;
  currency: QuoteCurrency;
  exchangeRate: number;
  exchangeRateDate: string;
  exchangeRateSource: "manual" | "api";
  taxRate: number;
  deliveryPlace: string;
  paymentTerms: string;
  commercialConditions: string;
  validUntil: string;
  savedValidity: SavedQuoteValidity | null;
  sourceChannel: QuoteSourceChannel;
  whatsappLeadId: string | null;
  captureMethod: QuoteCaptureMethod;
  originalQuoteDate: string;
  providedBy: QuoteProvider | null;
  createdByUserId: string | null;
  createdByName: string;
  branchId: string | null;
  branchName: string;
  client: Client | null;
  items: ManualQuoteItem[];
}

interface StoredQuote {
  customerReference?: string | null;
  quoteId: string;
  quoteDraftId: string;
  status: QuoteStatus;
  erpProfile: "GENERIC_TXT";
  erpExportState: "PENDIENTE" | "EXPORTADO";
  createdAt: string;
  updatedAt: string;
  createdByUserId: string | null;
  createdByName: string;
  branchId: string | null;
  branchName: string;
  currency: QuoteCurrency;
  exchangeRate: number;
  taxRate: number;
  deliveryPlace: string;
  paymentTerms: string;
  commercialConditions: string;
  validUntil?: string;
  sourceChannel: QuoteSourceChannel;
  whatsappLeadId: string | null;
  captureMethod: QuoteCaptureMethod;
  originalQuoteDate: string;
  providedBy: QuoteProvider | null;
  subtotal: number;
  tax: number;
  total: number;
  client: Client | null;
  items: ManualQuoteItem[];
}

interface HydrateQuoteClient {
  id: string;
  name: string;
  lastname: string;
  whatsappPhone: string;
  email: string;
  rfc: string;
  companyName: string;
  phone?: string;
  selectedContactId?: string | null;
  selectedContactName?: string | null;
}

interface HydrateQuoteInput {
  customerReference?: string | null;
  quoteId: string;
  quoteDraftId: string;
  status: QuoteStatus;
  createdByUserId: string | null;
  createdByName: string;
  branchId: string | null;
  branchName: string;
  currency: QuoteCurrency;
  exchangeRate: number;
  taxRate: number;
  deliveryPlace: string;
  paymentTerms: string;
  commercialConditions: string | null;
  validUntil: string;
  sourceChannel: QuoteSourceChannel;
  whatsappLeadId: string | null;
  captureMethod: QuoteCaptureMethod;
  originalQuoteDate: string;
  providedBy?: QuoteProvider | null;
  client: HydrateQuoteClient | null;
  items: ManualQuoteItem[];
}

interface ManualQuoteState {
  draft: ManualQuoteDraft;
  initializeDraft: (user?: User) => void;
  setCurrency: (currency: QuoteCurrency) => void;
  setExchangeRate: (exchangeRate: number) => void;
  setDeliveryPlace: (deliveryPlace: string) => void;
  setPaymentTerms: (paymentTerms: string) => void;
  setCommercialConditions: (commercialConditions: string) => void;
  setValidUntil: (validUntil: string) => void;
  setSourceChannel: (sourceChannel: QuoteSourceChannel) => void;
  setWhatsAppLeadId: (whatsappLeadId: string | null) => void;
  setOriginalQuoteDate: (originalQuoteDate: string) => void;
  setProvidedBy: (providedBy: QuoteProvider | null) => void;
  addProductFromErp: (product: ErpProduct) => void;
  assignErpProductToItem: (itemId: string, product: ErpProduct) => void;
  applyLocalProductErpLink: (itemId: string, productId: string, link: LocalProductErpLink) => void;
  unlinkErpProductFromItem: (itemId: string) => void;
  assignLocalProductToItem: (
    itemId: string,
    localProduct: LocalProductBatchResultItem["product"]
  ) => void;
  setItemsFromExtraction: (items: ExtractedQuoteItem[], customerReference?: string | null) => void;
  addItemsFromExtraction: (items: ExtractedQuoteItem[], customerReference?: string | null) => void;
  setItemsFromQuotedExcel: (items: ExtractedQuotedExcelItem[], currency: QuoteCurrency) => void;
  addItemsFromQuotedExcel: (items: ExtractedQuotedExcelItem[], currency: QuoteCurrency) => void;
  removeItem: (itemId: string) => void;
  removeItems: (itemIds: readonly string[]) => void;
  setItemQty: (itemId: string, qty: number) => void;
  setItemMargin: (itemId: string, marginPct: number) => void;
  setItemUnitPrice: (itemId: string, unitPrice: number) => void;
  setItemDeliveryTime: (itemId: string, deliveryTime: string) => void;
  setItemCustomerDescription: (itemId: string, customerDescription: string) => void;
  setItemComment: (itemId: string, itemComment: string) => void;
  setItemProcurementPrequote: (itemId: string, data: ProcurementPrequoteData) => void;
  setItemsProcurementPrequote: (updates: ProcurementPrequoteUpdate[]) => void;
  setClient: (client: Client | null) => void;
  setCustomerReference: (value: string) => void;
  useDetectedCustomerReference: () => void;
  hydrateDraftFromQuote: (quote: HydrateQuoteInput) => void;
  loadQuoteForEdit: (quoteId: string) => boolean;
  subtotal: () => number;
  tax: () => number;
  total: () => number;
  saveQuoteLocal: (status: QuoteStatus) => string;
  clearDraft: () => void;
}

const STORAGE_QUOTES_KEY = "cotizador-v2-saved-quotes";

const nowIso = () => new Date().toISOString();
const nowDateOnly = () => new Date().toISOString().slice(0, 10);
const round = (value: number) => Number(value.toFixed(2));
const roundMargin = (value: number) => Number(value.toFixed(1));

const emptyProcurementPrequote = (): EmptyProcurementPrequoteData => ({
  sellerSupplierId: null,
  sellerSupplierName: "",
  sellerQuotedUnitCost: null,
  sellerCostSource: null as SellerCostSource | null,
  sellerQuotedCurrency: "MXN",
  sellerQuotedExchangeRate: null,
  sellerQuotedBrand: "",
  sellerSupplierDescription: "",
  sellerSupplierOrigin: "",
  sellerSupplierQuoteValidUntil: "",
  sellerSupplierQuoteReference: "",
  sellerSupplierProductCode: "",
  sellerSupplierQuoteNotes: "",
  sellerOriginRestrictions: [],
  sellerDeliveryState: "",
  sellerSupplierDeliveryTime: "",
  purchaseStandard: "",
  purchaseDiameter: "",
  purchaseThickness: "",
  purchaseBore: "",
  technicalFamily: "",
  technicalAttributes: {},
});

const deliverySuggestion = (stock: number, costUsd: number, requestedQty = 1): string => {
  if (requestedQty > 0 && stock >= requestedQty) return "Inmediato";
  if (costUsd >= 100) return "4-6 semanas";
  if (costUsd >= 40) return "2-4 semanas";
  return "1-2 semanas";
};

const createClientDraftId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `mq_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const newDraft = (): ManualQuoteDraft => ({
  id: createClientDraftId(),
  savedQuoteId: null,
  status: "BORRADOR",
  currency: "MXN",
  exchangeRate: 17.25,
  exchangeRateDate: nowDateOnly(),
  exchangeRateSource: "manual",
  taxRate: 0.16,
  deliveryPlace: "",
  paymentTerms: "",
  commercialConditions: "",
  customerReference: "",
  detectedCustomerReference: null,
  validUntil: "",
  savedValidity: null,
  sourceChannel: "UNSPECIFIED",
  whatsappLeadId: null,
  captureMethod: "SYSTEM",
  originalQuoteDate: "",
  providedBy: null,
  createdByUserId: null,
  createdByName: "",
  branchId: null,
  branchName: "",
  client: null,
  items: [],
});

const normalizeImportedItemsToQuoteCurrency = (
  items: ManualQuoteItem[],
  currency: QuoteCurrency
): ManualQuoteItem[] => items.map((item) => (
  item.importedFromExcel
    ? {
        ...item,
        sourceCurrency: item.sourceCurrency ?? currency,
        sourceUnitPrice: item.sourceUnitPrice ?? item.unitPrice,
        sourceSubtotal: item.sourceSubtotal ?? item.subtotal,
      }
    : item
));

const getSellerPriceCostBase = (
  item: Pick<ManualQuoteItem,
    | "costUsd"
    | "costCurrency"
    | "qty"
    | "stock"
    | "erpCode"
    | "sellerQuotedUnitCost"
    | "sellerQuotedCurrency"
    | "sellerQuotedExchangeRate"
  >,
  currency: QuoteCurrency,
  exchangeRate: number
): number => {
  return getQuoteItemEffectiveCost(item, currency, exchangeRate).effectiveUnitCost;
};

const calculateMarginPct = (unitPrice: number, sellerPriceCostBase: number): number => {
  if (sellerPriceCostBase <= 0) return 0;
  const rawMargin = ((unitPrice / sellerPriceCostBase) - 1) * 100;
  return Math.abs(rawMargin) < 0.005 ? 0 : roundMargin(rawMargin);
};

const computeItem = (
  item: Omit<ManualQuoteItem, "unitPrice" | "subtotal" | "requiresReview">,
  currency: QuoteCurrency,
  exchangeRate: number
): ManualQuoteItem => {
  const sellerPriceCostBase = getSellerPriceCostBase(item, currency, exchangeRate);
  const normalizedMarginPct = roundMargin(item.marginPct);
  const hasExcelSourcePrice = item.importedFromExcel
    && Number.isFinite(item.sourceUnitPrice)
    && (item.sourceUnitPrice ?? 0) >= 0;
  const hasManualPrice = Number.isFinite(item.manualUnitPrice) && (item.manualUnitPrice ?? 0) >= 0;
  const unitPrice = hasExcelSourcePrice
    ? round(convertQuoteAmount(
        item.sourceUnitPrice ?? 0,
        item.sourceCurrency ?? currency,
        currency,
        exchangeRate
      ))
    : hasManualPrice
    ? round(Math.max(0, item.manualUnitPrice ?? 0))
    : sellerPriceCostBase > 0
      ? round(sellerPriceCostBase * (1 + normalizedMarginPct / 100))
      : round(0);
  const marginPct = hasManualPrice ? calculateMarginPct(unitPrice, sellerPriceCostBase) : normalizedMarginPct;
  const sourceSubtotal = hasExcelSourcePrice
    ? round((item.sourceUnitPrice ?? 0) * item.qty)
    : item.sourceSubtotal;
  const subtotal = round(unitPrice * item.qty);
  const requiresReview = getQuoteItemReviewIssues({ ...item, unitPrice }).length > 0;

  return {
    ...item,
    marginPct,
    unitPrice,
    subtotal,
    sourceSubtotal,
    requiresReview,
  };
};

const recalcItems = (items: ManualQuoteItem[], currency: QuoteCurrency, exchangeRate: number): ManualQuoteItem[] => {
  return items.map((item) =>
    computeItem(
      {
        id: item.id,
        localProductId: item.localProductId,
        erpCode: item.erpCode,
        ean: item.ean,
        customerDescription: item.customerDescription,
        customerDescriptionOriginal: item.customerDescriptionOriginal || item.customerDescription,
        customerDescriptionEditedAt: item.customerDescriptionEditedAt || null,
        customerDescriptionEditedByUser: item.customerDescriptionEditedByUser || null,
        customerUnit: item.customerUnit,
        erpDescription: item.erpDescription,
        unit: item.unit,
        qty: item.qty,
        stock: item.stock,
        deliveryTime: item.deliveryTime,
        itemComment: item.itemComment,
        sellerSupplierId: item.sellerSupplierId,
        sellerSupplierName: item.sellerSupplierName,
        sellerQuotedUnitCost: item.sellerQuotedUnitCost,
        sellerCostSource: item.sellerCostSource ?? null,
        sellerQuotedCurrency: item.sellerQuotedCurrency,
        sellerQuotedExchangeRate: item.sellerQuotedExchangeRate,
        sellerQuotedBrand: item.sellerQuotedBrand,
        sellerSupplierDescription: item.sellerSupplierDescription,
        sellerSupplierProductCode: item.sellerSupplierProductCode || "",
        sellerSupplierOrigin: item.sellerSupplierOrigin,
        sellerSupplierQuoteValidUntil: item.sellerSupplierQuoteValidUntil,
        sellerSupplierQuoteReference: item.sellerSupplierQuoteReference,
        sellerSupplierQuoteNotes: item.sellerSupplierQuoteNotes,
        sellerOriginRestrictions: item.sellerOriginRestrictions,
        sellerDeliveryState: item.sellerDeliveryState,
        sellerSupplierDeliveryTime: item.sellerSupplierDeliveryTime,
        purchaseStandard: item.purchaseStandard,
        purchaseDiameter: item.purchaseDiameter,
        purchaseThickness: item.purchaseThickness,
        purchaseBore: item.purchaseBore,
        technicalFamily: item.technicalFamily,
        technicalAttributes: item.technicalAttributes,
        costUsd: item.costUsd,
        costCurrency: item.costCurrency,
        erpSaleCurrency: item.erpSaleCurrency,
        marginPct: item.marginPct,
        manualUnitPrice: item.manualUnitPrice,
        sourceCurrency: item.sourceCurrency,
        sourceUnitPrice: item.sourceUnitPrice,
        sourceSubtotal: item.sourceSubtotal,
        sourceRequiresReview: item.sourceRequiresReview,
        importedFromExcel: item.importedFromExcel,
      },
      currency,
      exchangeRate
    )
  );
};

const createItemsFromExtraction = (
  items: ExtractedQuoteItem[],
  currency: QuoteCurrency,
  exchangeRate: number
): ManualQuoteItem[] =>
  items.map((item) => {
    const normalizedUnit = normalizeMeasurementUnit(item.unidad_original) ?? normalizeMeasurementUnit(item.unidad_normalizada);
    return computeItem(
      {
        id: `itm_${Math.random().toString(36).slice(2, 10)}`,
        localProductId: null,
        erpCode: "",
        ean: "",
        customerDescription: (item.description_normalizada || item.description_original || "").toString().trim().toUpperCase(),
        customerDescriptionOriginal: (item.description_original || item.description_normalizada || "").toString().trim(),
        customerDescriptionEditedAt: null,
        customerDescriptionEditedByUser: null,
        customerUnit: (item.unidad_original || item.unidad_normalizada || "").toString().trim(),
        erpDescription: "",
        unit: normalizedUnit ?? "",
        qty: item.cantidad ?? 0,
        stock: 0,
        deliveryTime: "Por definir",
        itemComment: "",
        ...emptyProcurementPrequote(),
        costUsd: 0,
        costCurrency: "MXN" as const,
        erpSaleCurrency: null,
        marginPct: 0,
        manualUnitPrice: undefined,
        sourceRequiresReview: item.requiere_revision || normalizedUnit === null,
      },
      currency,
      exchangeRate
    );
  });

const createItemsFromQuotedExcel = (
  items: ExtractedQuotedExcelItem[],
  currency: QuoteCurrency,
  exchangeRate: number
): ManualQuoteItem[] =>
  items.map((item) => {
    const normalizedUnit = normalizeMeasurementUnit(item.unidad);
    return computeItem(
      {
        id: `itm_${Math.random().toString(36).slice(2, 10)}`,
        localProductId: null,
        erpCode: "",
        ean: "",
        customerDescription: (item.description_normalizada || item.description_original || "").trim().toUpperCase(),
        customerDescriptionOriginal: (item.description_original || item.description_normalizada || "").trim(),
        customerDescriptionEditedAt: null,
        customerDescriptionEditedByUser: null,
        customerUnit: (item.unidad || "").trim(),
        erpDescription: "",
        unit: normalizedUnit ?? (item.unidad || "").trim(),
        qty: item.cantidad ?? 0,
        stock: 0,
        deliveryTime: (item.tiempo_entrega || "").trim(),
        itemComment: "",
        ...emptyProcurementPrequote(),
        costUsd: 0,
        costCurrency: item.moneda ?? currency,
        erpSaleCurrency: null,
        marginPct: 0,
        manualUnitPrice: undefined,
        sourceCurrency: item.moneda ?? currency,
        sourceUnitPrice: item.precio_vendedor ?? undefined,
        sourceSubtotal: item.subtotal ?? undefined,
        sourceRequiresReview: item.requiere_revision || !item.moneda,
        importedFromExcel: true,
      },
      currency,
      exchangeRate
    );
  });

const readStoredQuotes = (): StoredQuote[] => {
  if (typeof window === "undefined") return [];

  const raw = window.localStorage.getItem(STORAGE_QUOTES_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as StoredQuote[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeStoredQuotes = (quotes: StoredQuote[]): void => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_QUOTES_KEY, JSON.stringify(quotes));
};

export const useManualQuoteStore = create<ManualQuoteState>()(persist((set, get) => ({
  draft: newDraft(),

  initializeDraft: (user) =>
    set((state) => ({
      draft: {
        ...state.draft,
        createdByUserId: user?.id ?? null,
        createdByName: user ? `${user.name} ${user.lastname}` : "",
        branchId: user?.branchId ?? null,
        branchName: user?.branch?.name ?? "",
      },
    })),

  setCurrency: (currency) =>
    set((state) => {
      if (currency === state.draft.currency || state.draft.captureMethod === "EXCEL_IMPORT") return state;
      const convertedItems = state.draft.items.map((item) => ({
        ...item,
        manualUnitPrice: Number.isFinite(item.manualUnitPrice)
          ? round(convertQuoteAmount(item.manualUnitPrice ?? 0, state.draft.currency, currency, state.draft.exchangeRate))
          : undefined,
      }));
      return {
        draft: {
          ...state.draft,
          currency,
          items: recalcItems(convertedItems, currency, state.draft.exchangeRate),
        },
      };
    }),

  setExchangeRate: (exchangeRate) =>
    set((state) => ({
      draft: {
        ...state.draft,
        exchangeRate,
        exchangeRateDate: nowDateOnly(),
        exchangeRateSource: "manual",
        items: recalcItems(state.draft.items, state.draft.currency, exchangeRate),
      },
    })),

  setDeliveryPlace: (deliveryPlace) =>
    set((state) => ({
      draft: {
        ...state.draft,
        deliveryPlace,
      },
    })),

  setPaymentTerms: (paymentTerms) =>
    set((state) => ({
      draft: {
        ...state.draft,
        paymentTerms,
      },
    })),

  setCommercialConditions: (commercialConditions) =>
    set((state) => ({ draft: { ...state.draft, commercialConditions } })),

  setValidUntil: (validUntil) =>
    set((state) => ({ draft: { ...state.draft, validUntil } })),

  setSourceChannel: (sourceChannel) =>
    set((state) => ({
      draft: {
        ...state.draft,
        sourceChannel,
      },
    })),

  setWhatsAppLeadId: (whatsappLeadId) =>
    set((state) => ({
      draft: {
        ...state.draft,
        whatsappLeadId,
      },
    })),

  setOriginalQuoteDate: (originalQuoteDate) =>
    set((state) => ({
      draft: { ...state.draft, originalQuoteDate },
    })),

  setProvidedBy: (providedBy) =>
    set((state) => ({
      draft: {
        ...state.draft,
        providedBy,
      },
    })),

  addProductFromErp: (product) =>
    set((state) => {
      const base = {
        id: `itm_${Math.random().toString(36).slice(2, 10)}`,
        localProductId: null,
        erpCode: product.code,
        ean: product.ean,
        customerDescription: "",
        customerDescriptionOriginal: "",
        customerDescriptionEditedAt: null,
        customerDescriptionEditedByUser: null,
        customerUnit: "",
        erpDescription: product.description,
        unit: product.unit,
        qty: 1,
        stock: product.stock,
        deliveryTime: deliverySuggestion(product.stock, product.costUsd),
        itemComment: "",
        ...emptyProcurementPrequote(),
        sellerCostSource: "ERP_COST" as const,
        costUsd: product.costUsd,
        costCurrency: "MXN" as const,
        erpSaleCurrency: product.saleCurrency,
        marginPct: 15,
        sourceRequiresReview: false,
      };

      const nextItem = computeItem(base, state.draft.currency, state.draft.exchangeRate);

      return {
        draft: {
          ...state.draft,
          items: [...state.draft.items, nextItem],
        },
      };
    }),

  assignErpProductToItem: (itemId, product) =>
    set((state) => {
      const nextItems = state.draft.items.map((item) => {
        if (item.id !== itemId) return item;

        return {
          ...item,
          ...emptyProcurementPrequote(),
          sellerCostSource: "ERP_COST" as const,
          localProductId: null,
          erpCode: product.code,
          ean: product.ean,
          erpDescription: product.description,
          unit: product.unit,
          stock: product.stock,
          deliveryTime: item.importedFromExcel
            ? item.deliveryTime
            : deliverySuggestion(product.stock, product.costUsd, item.qty),
          costUsd: product.costUsd,
          costCurrency: "MXN" as const,
          erpSaleCurrency: product.saleCurrency,
          marginPct: item.marginPct > 0 ? item.marginPct : 15,
          sourceRequiresReview: false,
          manualUnitPrice: item.importedFromExcel ? item.manualUnitPrice : undefined,
        };
      });

      return {
        draft: {
          ...state.draft,
          items: recalcItems(nextItems, state.draft.currency, state.draft.exchangeRate),
        },
      };
    }),

  applyLocalProductErpLink: (itemId, productId, link) =>
    set((state) => {
      if (state.draft.captureMethod !== "SYSTEM" || !["BORRADOR", "PENDIENTE", "CAMBIOS_SOLICITADOS"].includes(state.draft.status)
        || state.draft.branchId && state.draft.branchId !== link.branch.id) return state;
      const items = state.draft.items.map(item => item.id === itemId && item.localProductId === productId && !item.erpCode
        ? { ...item, erpCode: link.erpCode, ean: link.erpEan ?? "", erpDescription: link.erpDescription }
        : item);
      return { draft: { ...state.draft, items } };
    }),

  unlinkErpProductFromItem: (itemId) =>
    set((state) => {
      const target = state.draft.items.find((item) => item.id === itemId);
      if (!target || !canUnlinkQuoteErpProduct(state.draft, target)) return state;
      const items = state.draft.items.map((item) => item.id === itemId
        ? computeItem(clearQuoteErpLink(item), state.draft.currency, state.draft.exchangeRate)
        : item);
      return { draft: { ...state.draft, items } };
    }),

  assignLocalProductToItem: (itemId, localProduct) =>
    set((state) => {
      const nextItems = state.draft.items.map((item) => {
        if (item.id !== itemId) return item;

        return {
          ...item,
          localProductId: localProduct.id,
          erpCode: "",
          ean: localProduct.ean || item.ean,
          customerDescription: item.customerDescription.trim() || localProduct.description.trim(),
          erpDescription: "",
          unit: localProduct.unit,
          marginPct: item.marginPct > 0 ? item.marginPct : 15,
          sourceRequiresReview: false,
          manualUnitPrice: item.importedFromExcel ? item.manualUnitPrice : undefined,
        };
      });

      return {
        draft: {
          ...state.draft,
          items: recalcItems(nextItems, state.draft.currency, state.draft.exchangeRate),
        },
      };
    }),

  setItemsFromExtraction: (items, customerReference) =>
    set((state) => {
      const nextItems = createItemsFromExtraction(items, state.draft.currency, state.draft.exchangeRate);

      return {
        draft: {
          ...state.draft,
          status: "BORRADOR",
          items: nextItems,
          ...applyExtractedCustomerReference(state.draft, customerReference),
        },
      };
    }),

  addItemsFromExtraction: (items, customerReference) =>
    set((state) => ({
      draft: {
        ...state.draft,
        status: "BORRADOR",
        items: [...state.draft.items, ...createItemsFromExtraction(items, state.draft.currency, state.draft.exchangeRate)],
        ...applyExtractedCustomerReference(state.draft, customerReference),
      },
    })),

  setItemsFromQuotedExcel: (items, currency) =>
    set((state) => ({
      draft: {
        ...state.draft,
        status: "BORRADOR",
        currency,
        captureMethod: "EXCEL_IMPORT",
        originalQuoteDate: state.draft.originalQuoteDate || nowDateOnly(),
        items: createItemsFromQuotedExcel(items, currency, state.draft.exchangeRate),
      },
    })),

  addItemsFromQuotedExcel: (items, currency) =>
    set((state) => {
      const existingItems = currency === state.draft.currency
        ? state.draft.items
        : recalcItems(
            state.draft.items.map((item) => ({
              ...item,
              manualUnitPrice: Number.isFinite(item.manualUnitPrice)
                ? round(convertQuoteAmount(item.manualUnitPrice ?? 0, state.draft.currency, currency, state.draft.exchangeRate))
                : undefined,
            })),
            currency,
            state.draft.exchangeRate
          );

      return {
        draft: {
          ...state.draft,
          status: "BORRADOR",
          currency,
          captureMethod: "EXCEL_IMPORT",
          originalQuoteDate: state.draft.originalQuoteDate || nowDateOnly(),
          items: [
            ...existingItems,
            ...createItemsFromQuotedExcel(items, currency, state.draft.exchangeRate),
          ],
        },
      };
    }),

  removeItem: (itemId) =>
    set((state) => ({
      draft: {
        ...state.draft,
        items: state.draft.items.filter((item) => item.id !== itemId),
      },
    })),

  removeItems: (itemIds) =>
    set((state) => {
      if (!canRemoveQuoteItems(state.draft)) return state;
      const items = removeQuoteItems(state.draft.items, itemIds);
      return items === state.draft.items ? state : { draft: { ...state.draft, items } };
    }),

  setItemQty: (itemId, qty) =>
    set((state) => ({
      draft: {
        ...state.draft,
        items: recalcItems(
          state.draft.items.map((item) => (item.id === itemId ? { ...item, qty } : item)),
          state.draft.currency,
          state.draft.exchangeRate
        ),
      },
    })),

  setItemMargin: (itemId, marginPct) =>
    set((state) => ({
      draft: {
        ...state.draft,
        items: recalcItems(
          state.draft.items.map((item) =>
            item.id === itemId ? { ...item, marginPct: roundMargin(marginPct), manualUnitPrice: undefined } : item
          ),
          state.draft.currency,
          state.draft.exchangeRate
        ),
      },
    })),

  setItemUnitPrice: (itemId, unitPrice) =>
    set((state) => {
      const safeUnitPrice = round(Math.max(0, unitPrice));

      const nextItems = state.draft.items.map((item) => {
        if (item.id !== itemId) return item;
        if (item.importedFromExcel) {
          return {
            ...item,
            sourceUnitPrice: safeUnitPrice,
            sourceSubtotal: round(safeUnitPrice * item.qty),
            manualUnitPrice: undefined,
          };
        }
        if (Math.abs(safeUnitPrice - item.unitPrice) < 0.000001) {
          return item;
        }

        const sellerPriceCostBase = getSellerPriceCostBase(item, state.draft.currency, state.draft.exchangeRate);

        return {
          ...item,
          manualUnitPrice: safeUnitPrice,
          marginPct: calculateMarginPct(safeUnitPrice, sellerPriceCostBase),
        };
      });

      return {
        draft: {
          ...state.draft,
          items: recalcItems(nextItems, state.draft.currency, state.draft.exchangeRate),
        },
      };
    }),

  setItemDeliveryTime: (itemId, deliveryTime) =>
    set((state) => ({
      draft: {
        ...state.draft,
        items: recalcItems(
          state.draft.items.map((item) =>
            item.id === itemId ? { ...item, deliveryTime } : item
          ),
          state.draft.currency,
          state.draft.exchangeRate
        ),
      },
    })),

  setItemCustomerDescription: (itemId, customerDescription) =>
    set((state) => ({
      draft: {
        ...state.draft,
        items: state.draft.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                customerDescription,
                customerDescriptionEditedAt: new Date().toISOString(),
              }
            : item
        ),
      },
    })),

  setItemComment: (itemId, itemComment) =>
    set((state) => ({
      draft: {
        ...state.draft,
        items: state.draft.items.map((item) => (item.id === itemId ? { ...item, itemComment } : item)),
      },
    })),

  setItemProcurementPrequote: (itemId, data) =>
    set((state) => {
      const items = state.draft.items.map((item) => {
        if (item.id !== itemId) return item;
        const updatedItem = { ...item, ...data };
        return {
          ...updatedItem,
          manualUnitPrice: item.manualUnitPrice ?? (item.unitPrice > 0 ? item.unitPrice : undefined),
        };
      });

      return {
        draft: {
          ...state.draft,
          items: recalcItems(items, state.draft.currency, state.draft.exchangeRate),
        },
      };
    }),

  setItemsProcurementPrequote: (updates) =>
    set((state) => {
      const updatesByItemId = new Map(updates.map((update) => [update.itemId, update.data]));
      const items = state.draft.items.map((item) => {
        const data = updatesByItemId.get(item.id);
        if (!data) return item;

        const updatedItem = { ...item, ...data };
        return {
          ...updatedItem,
          manualUnitPrice: item.manualUnitPrice ?? (item.unitPrice > 0 ? item.unitPrice : undefined),
        };
      });

      return {
        draft: {
          ...state.draft,
          items: recalcItems(items, state.draft.currency, state.draft.exchangeRate),
        },
      };
    }),

  setCustomerReference: (customerReference) =>
    set((state) => ({ draft: { ...state.draft, customerReference, detectedCustomerReference: null } })),

  useDetectedCustomerReference: () =>
    set((state) => state.draft.detectedCustomerReference
      ? { draft: { ...state.draft, customerReference: state.draft.detectedCustomerReference } }
      : state),

  setClient: (client) =>
    set((state) => ({
      draft: {
        ...state.draft,
        client,
      },
    })),

  hydrateDraftFromQuote: (quote) =>
    set((state) => {
      const normalizedItems = quote.items.map((item) => ({
        ...item,
        unit: item.localProductId ? item.unit : normalizeMeasurementUnit(item.unit) ?? item.unit,
        localProductId: item.localProductId || null,
        ean: item.ean || item.erpCode,
        customerDescription: item.customerDescription || (!item.erpCode ? item.erpDescription || "" : ""),
        customerDescriptionOriginal:
          item.customerDescriptionOriginal || item.customerDescription || (!item.erpCode ? item.erpDescription || "" : ""),
        customerDescriptionEditedAt: item.customerDescriptionEditedAt || null,
        customerDescriptionEditedByUser: item.customerDescriptionEditedByUser || null,
        customerUnit: item.customerUnit || (!item.erpCode ? item.unit || "" : ""),
        itemComment: item.itemComment || "",
        sellerSupplierId: item.sellerSupplierId || null,
        sellerSupplierName: item.sellerSupplierName || "",
        sellerQuotedUnitCost: Number.isFinite(item.sellerQuotedUnitCost) ? item.sellerQuotedUnitCost : null,
        sellerCostSource: (item.sellerQuotedUnitCost ?? 0) > 0
          ? item.sellerCostSource ?? "ESTIMATED"
          : item.erpCode?.trim() ? "ERP_COST" : null,
        sellerQuotedCurrency: item.sellerQuotedCurrency || "MXN",
        sellerQuotedExchangeRate: Number.isFinite(item.sellerQuotedExchangeRate) ? item.sellerQuotedExchangeRate : null,
        sellerQuotedBrand: item.sellerQuotedBrand || "",
        sellerSupplierDescription: item.sellerSupplierDescription || "",
        sellerSupplierProductCode: item.sellerSupplierProductCode || "",
        sellerSupplierOrigin: item.sellerSupplierOrigin || "",
        sellerSupplierQuoteValidUntil: item.sellerSupplierQuoteValidUntil || "",
        sellerSupplierQuoteReference: item.sellerSupplierQuoteReference || "",
        sellerSupplierQuoteNotes: item.sellerSupplierQuoteNotes || "",
        sellerOriginRestrictions: Array.isArray(item.sellerOriginRestrictions) ? item.sellerOriginRestrictions : [],
        sellerDeliveryState: item.sellerDeliveryState || "",
        sellerSupplierDeliveryTime: item.sellerSupplierDeliveryTime || "",
        purchaseStandard: item.purchaseStandard || "",
        purchaseDiameter: item.purchaseDiameter || "",
        purchaseThickness: item.purchaseThickness || "",
        purchaseBore: item.purchaseBore || "",
        technicalFamily: item.technicalFamily || "",
        technicalAttributes: item.technicalAttributes || {},
        erpDescription: item.erpCode ? item.erpDescription : "",
        costCurrency: item.erpCode && !item.localProductId ? "MXN" : item.costCurrency || "MXN",
        erpSaleCurrency: item.erpSaleCurrency ?? (item.erpCode && !item.localProductId ? item.costCurrency || "MXN" : null),
        sourceRequiresReview: item.sourceRequiresReview || false,
        sourceCurrency: item.importedFromExcel ? item.sourceCurrency ?? quote.currency : item.sourceCurrency,
        sourceUnitPrice: item.importedFromExcel ? item.sourceUnitPrice ?? item.unitPrice : item.sourceUnitPrice,
        sourceSubtotal: item.importedFromExcel ? item.sourceSubtotal ?? item.subtotal : item.sourceSubtotal,
        manualUnitPrice: item.importedFromExcel ? undefined : item.unitPrice > 0 ? item.unitPrice : undefined,
      }));

      const loadedItems = recalcItems(normalizedItems, quote.currency, quote.exchangeRate);
      const hydratedClient = quote.client
        ? {
            ...quote.client,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdByUserId: quote.createdByUserId,
            createdByName: quote.createdByName,
            updatedByUserId: quote.createdByUserId,
            updatedByName: quote.createdByName,
          }
        : null;

      return {
        draft: {
          ...state.draft,
          id: quote.quoteDraftId,
          savedQuoteId: quote.quoteId,
          status: quote.status,
          currency: quote.currency,
          exchangeRate: quote.exchangeRate,
          exchangeRateDate: nowDateOnly(),
          exchangeRateSource: "manual",
          taxRate: quote.taxRate,
          deliveryPlace: quote.deliveryPlace,
          paymentTerms: quote.paymentTerms,
          commercialConditions: quote.commercialConditions || "",
          customerReference: quote.customerReference ?? "",
          detectedCustomerReference: null,
          validUntil: quote.validUntil,
          savedValidity: { validUntil: quote.validUntil, captureMethod: quote.captureMethod, originalQuoteDate: quote.originalQuoteDate || "" },
          sourceChannel: quote.sourceChannel || "UNSPECIFIED",
          whatsappLeadId: quote.whatsappLeadId || null,
          captureMethod: quote.captureMethod || "SYSTEM",
          originalQuoteDate: quote.originalQuoteDate || "",
          providedBy: quote.providedBy || null,
          createdByUserId: quote.createdByUserId,
          createdByName: quote.createdByName,
          branchId: quote.branchId,
          branchName: quote.branchName,
          client: hydratedClient,
          items: loadedItems,
        },
      };
    }),

  loadQuoteForEdit: (quoteId) => {
    const stored = readStoredQuotes().find((quote) => quote.quoteId === quoteId);
    if (!stored) return false;

    const normalizedItems = stored.items.map((item) => ({
      ...item,
      unit: item.localProductId ? item.unit : normalizeMeasurementUnit(item.unit) ?? item.unit,
      localProductId: item.localProductId || null,
      ean: item.ean || item.erpCode,
      customerDescription: item.customerDescription || (!item.erpCode ? item.erpDescription || "" : ""),
      customerDescriptionOriginal:
        item.customerDescriptionOriginal || item.customerDescription || (!item.erpCode ? item.erpDescription || "" : ""),
      customerDescriptionEditedAt: item.customerDescriptionEditedAt || null,
      customerDescriptionEditedByUser: item.customerDescriptionEditedByUser || null,
      customerUnit: item.customerUnit || (!item.erpCode ? item.unit || "" : ""),
      itemComment: item.itemComment || "",
      sellerSupplierId: item.sellerSupplierId || null,
      sellerSupplierName: item.sellerSupplierName || "",
      sellerQuotedUnitCost: Number.isFinite(item.sellerQuotedUnitCost) ? item.sellerQuotedUnitCost : null,
      sellerCostSource: (item.sellerQuotedUnitCost ?? 0) > 0
        ? item.sellerCostSource ?? "ESTIMATED"
        : item.erpCode?.trim() ? "ERP_COST" : null,
      sellerQuotedCurrency: item.sellerQuotedCurrency || "MXN",
      sellerQuotedExchangeRate: Number.isFinite(item.sellerQuotedExchangeRate) ? item.sellerQuotedExchangeRate : null,
      sellerQuotedBrand: item.sellerQuotedBrand || "",
      sellerSupplierDescription: item.sellerSupplierDescription || "",
      sellerSupplierProductCode: item.sellerSupplierProductCode || "",
      sellerSupplierOrigin: item.sellerSupplierOrigin || "",
      sellerSupplierQuoteValidUntil: item.sellerSupplierQuoteValidUntil || "",
      sellerSupplierQuoteReference: item.sellerSupplierQuoteReference || "",
      sellerSupplierQuoteNotes: item.sellerSupplierQuoteNotes || "",
      sellerOriginRestrictions: Array.isArray(item.sellerOriginRestrictions) ? item.sellerOriginRestrictions : [],
      sellerDeliveryState: item.sellerDeliveryState || "",
      sellerSupplierDeliveryTime: item.sellerSupplierDeliveryTime || "",
      purchaseStandard: item.purchaseStandard || "",
      purchaseDiameter: item.purchaseDiameter || "",
      purchaseThickness: item.purchaseThickness || "",
      purchaseBore: item.purchaseBore || "",
      technicalFamily: item.technicalFamily || "",
      technicalAttributes: item.technicalAttributes || {},
      erpDescription: item.erpCode ? item.erpDescription : "",
      costCurrency: item.erpCode && !item.localProductId ? "MXN" : item.costCurrency || "MXN",
      erpSaleCurrency: item.erpSaleCurrency ?? (item.erpCode && !item.localProductId ? item.costCurrency || "MXN" : null),
      sourceRequiresReview: item.sourceRequiresReview || false,
      sourceCurrency: item.importedFromExcel ? item.sourceCurrency ?? stored.currency : item.sourceCurrency,
      sourceUnitPrice: item.importedFromExcel ? item.sourceUnitPrice ?? item.unitPrice : item.sourceUnitPrice,
      sourceSubtotal: item.importedFromExcel ? item.sourceSubtotal ?? item.subtotal : item.sourceSubtotal,
      manualUnitPrice: item.importedFromExcel ? undefined : item.unitPrice > 0 ? item.unitPrice : undefined,
    }));

    const loadedItems = recalcItems(normalizedItems, stored.currency, stored.exchangeRate);

    set((state) => ({
      draft: {
        ...state.draft,
        id: stored.quoteDraftId,
        savedQuoteId: stored.quoteId,
        status: stored.status,
        currency: stored.currency,
        exchangeRate: stored.exchangeRate,
        exchangeRateDate: nowDateOnly(),
        exchangeRateSource: "manual",
        taxRate: stored.taxRate,
        deliveryPlace: stored.deliveryPlace || "L.A.B. OBRA",
        paymentTerms: stored.paymentTerms || "CONTADO",
        commercialConditions: stored.commercialConditions || "",
        customerReference: stored.customerReference ?? "",
        detectedCustomerReference: null,
        validUntil: stored.validUntil ?? "",
        savedValidity: stored.validUntil ? { validUntil: stored.validUntil, captureMethod: stored.captureMethod, originalQuoteDate: stored.originalQuoteDate || "" } : null,
        sourceChannel: stored.sourceChannel || "UNSPECIFIED",
        whatsappLeadId: stored.whatsappLeadId || null,
        captureMethod: stored.captureMethod || "SYSTEM",
        originalQuoteDate: stored.originalQuoteDate || "",
        providedBy: stored.providedBy || null,
        createdByUserId: stored.createdByUserId,
        createdByName: stored.createdByName,
        branchId: stored.branchId,
        branchName: stored.branchName,
        client: stored.client,
        items: loadedItems,
      },
    }));

    return true;
  },

  subtotal: () => round(get().draft.items.reduce((acc, item) => acc + item.subtotal, 0)),
  tax: () => round(get().subtotal() * get().draft.taxRate),
  total: () => round(get().subtotal() + get().tax()),

  saveQuoteLocal: (status) => {
    const state = get();
    const now = nowIso();

    const existing = readStoredQuotes();
    const existingQuote = state.draft.savedQuoteId
      ? existing.find((quote) => quote.quoteId === state.draft.savedQuoteId)
      : undefined;

    const quoteId = existingQuote?.quoteId ?? state.draft.savedQuoteId ?? `COT-${Date.now()}`;

    const nextQuote: StoredQuote = {
      quoteId,
      quoteDraftId: state.draft.id,
      status,
      erpProfile: "GENERIC_TXT",
      erpExportState: "PENDIENTE",
      createdAt: existingQuote?.createdAt ?? now,
      updatedAt: now,
      createdByUserId: state.draft.createdByUserId,
      createdByName: state.draft.createdByName,
      branchId: state.draft.branchId,
      branchName: state.draft.branchName,
      currency: state.draft.currency,
      exchangeRate: state.draft.exchangeRate,
      taxRate: state.draft.taxRate,
      deliveryPlace: state.draft.deliveryPlace,
      paymentTerms: state.draft.paymentTerms,
      commercialConditions: state.draft.commercialConditions,
      customerReference: state.draft.customerReference.trim() || null,
      validUntil: state.draft.validUntil,
      sourceChannel: state.draft.sourceChannel,
      whatsappLeadId: state.draft.whatsappLeadId,
      captureMethod: state.draft.captureMethod,
      originalQuoteDate: state.draft.originalQuoteDate,
      providedBy: state.draft.providedBy,
      subtotal: state.subtotal(),
      tax: state.tax(),
      total: state.total(),
      client: state.draft.client,
      items: state.draft.items,
    };

    const nextQuotes = existing.filter((quote) => quote.quoteId !== quoteId);
    writeStoredQuotes([nextQuote, ...nextQuotes]);

    return quoteId;
  },

  clearDraft: () =>
    set((state) => ({
      draft: {
        ...newDraft(),
        createdByUserId: state.draft.createdByUserId,
        createdByName: state.draft.createdByName,
        branchId: state.draft.branchId,
        branchName: state.draft.branchName,
      },
    })),
}), {
  name: "cotizador-v2-manual-quote-draft",
  partialize: (state) => ({ draft: state.draft }),
  merge: (persistedState, currentState) => {
    const persisted = persistedState as { draft?: ManualQuoteDraft & { validityDays?: number } };
    if (!persisted.draft) return currentState;

    const migratedDraft = {
      ...persisted.draft,
      validUntil: persisted.draft.validUntil ?? legacyQuoteValidityDate(persisted.draft.exchangeRateDate, persisted.draft.validityDays),
      savedValidity: persisted.draft.savedValidity ?? null,
      customerReference: persisted.draft.customerReference ?? "",
      detectedCustomerReference: persisted.draft.detectedCustomerReference ?? null,
      items: persisted.draft.items.map((item) => {
        const hasErpProduct = Boolean(item.erpCode?.trim());
        return {
          ...item,
          costCurrency: hasErpProduct && !item.localProductId ? "MXN" as const : item.costCurrency || "MXN",
          erpSaleCurrency: item.erpSaleCurrency ?? (hasErpProduct && !item.localProductId ? item.costCurrency || "MXN" : null),
        };
      }),
    };
    const draft = migratedDraft.captureMethod === "EXCEL_IMPORT"
      ? {
          ...migratedDraft,
          items: normalizeImportedItemsToQuoteCurrency(
            migratedDraft.items,
            migratedDraft.currency
          ),
        }
      : migratedDraft;

    return {
      ...currentState,
      ...persisted,
      draft,
    };
  },
}));
