export type StockStatus = "in_stock" | "low_stock" | "out_of_stock" | "expiring_soon" | "expired";

export interface ShopProfile {
  id: string;
  name: string;
  ownerName: string;
  businessType: string;
  phone: string;
  address: string;
  gstNumber: string;
  currency: string;
  whatsappNumber?: string;
  instagramHandle?: string;
  facebookPage?: string;
  /** IANA timezone used to display times (storage is always UTC). */
  timezone?: string;
}

export interface InventoryBatch {
  id: string;
  productId: string;
  batchNumber: string;
  quantity: number;
  initialQuantity: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  discountPercent: number;
  manufacturingDate: string;
  expiryDate: string;
  qrCodePayload: string;
  createdAt: string;
  /** Derived (API output only): units held by active customer-order reservations. */
  reservedQuantity?: number;
  /** Derived (API output only): quantity - reservedQuantity. */
  availableQuantity?: number;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  lowStockThreshold: number;
  imageUrl: string;
  barcode?: string;
  isArchived: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductWithBatches extends Product {
  batches: InventoryBatch[];
  totalQuantity: number;
  earliestExpiry: string | null;
  status: StockStatus;
  /** Derived: physical stock held by active customer-order reservations. */
  reservedQuantity?: number;
  /** Derived: totalQuantity - reservedQuantity. */
  availableQuantity?: number;
  /** Derived: number of active reservation records for this product. */
  activeReservations?: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  movementType: "IN_QR" | "IN_VOICE" | "IN_MANUAL" | "OUT_SALE" | "OUT_BILL" | "ADJUSTMENT";
  quantityChange: number;
  reason: string;
  createdAt: string;
}

export interface BillLineItem {
  id: string;
  rawName: string;
  matchedProductId: string | null;
  matchedProductName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  confidence: "high" | "medium" | "low";
}

export interface UploadedBill {
  id: string;
  fileName: string;
  fileHash: string;
  billDate: string;
  totalAmount: number;
  status: "pending" | "confirmed" | "rejected";
  items: BillLineItem[];
  createdAt: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  unitPrice: number;
  purchasePrice: number;
  discountAmount: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  billId?: string;
  saleDate: string;
  totalAmount: number;
  totalDiscount: number;
  paymentMethod: "Cash" | "UPI" | "Card";
  source: "manual" | "bill_scan" | "customer_order";
  /** Set when the sale was created by a customer order pickup. */
  orderId?: string;
  items: SaleItem[];
}

export interface DiscountRecommendation {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  batchId: string;
  batchNumber: string;
  availableQuantity: number;
  expiryDate: string;
  daysRemaining: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  avgDailySales: number;
  suggestedDiscountPercent: number;
  suggestedSellingPrice: number;
  reason: string;
  estimatedRevenue: number;
  potentialLossAvoided: number;
  status: "pending" | "applied" | "dismissed";
  belowCostWarning: boolean;
}

export interface CampaignProductItem {
  productId: string;
  productName: string;
  batchId: string;
  originalPrice: number;
  discountPercent: number;
  offerPrice: number;
}

export interface Campaign {
  id: string;
  title: string;
  festival: string;
  message: string;
  startDate: string;
  endDate: string;
  backgroundUrl?: string;
  products: CampaignProductItem[];
  status: "draft" | "active" | "shared";
  createdAt: string;
}

export interface SocialIntegrationStatus {
  platform: "whatsapp" | "instagram" | "facebook";
  connected: boolean;
  accountName: string | null;
  configuredInEnv: boolean;
  note: string;
}

export interface ComboOfferItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface ComboOffer {
  id: string;
  name: string;
  items: ComboOfferItem[];
  regularTotal: number;
  comboPrice: number;
  savings: number;
  note?: string;
  isActive: boolean;
  createdAt: string;
}

export type OrderStatus = "PENDING" | "COMPLETED" | "EXPIRED" | "CANCELLED";

export interface CustomerOrder {
  id: string;
  shopId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  status: OrderStatus;
  totalAmount: number;
  totalItems: number;
  /** All timestamps are UTC ISO strings. */
  createdAt: string;
  expiresAt: string;
  completedAt?: string;
  cancelledAt?: string;
  expiredAt?: string;
  cancelReason?: string;
  /** SHA-256 of the QR token. The raw token is never stored. */
  qrTokenHash: string;
  qrTokenConsumedAt?: string;
  /** Set when the QR is invalidated by expiry/cancellation. */
  qrTokenInvalidatedAt?: string;
  /** SHA-256 of the customer's order-access token. */
  accessTokenHash: string;
  saleId?: string;
  paymentMethod?: "Cash" | "UPI" | "Card";
}

export interface CustomerOrderItem {
  id: string;
  orderId: string;
  productId: string;
  productNameSnapshot: string;
  brandSnapshot: string;
  unitSnapshot: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Set when this line came from a combo offer. */
  comboId?: string;
}

export type ReservationStatus = "ACTIVE" | "FULFILLED" | "RELEASED";

export interface OrderReservation {
  id: string;
  orderId: string;
  orderItemId: string;
  productId: string;
  batchId: string;
  batchNumberSnapshot: string;
  reservedQuantity: number;
  expiryDateSnapshot: string;
  status: ReservationStatus;
  createdAt: string;
  releasedAt?: string;
  releaseReason?: "EXPIRED" | "CANCELLED" | "FULFILLED";
}

export interface WriteOffRecord {
  id: string;
  productId: string;
  productName: string;
  category: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  purchasePrice: number;
  totalLoss: number;
  expiryDate?: string;
  reason: string;
  writtenOffAt: string;
}

export interface RetailDatabase {
  shop: ShopProfile;
  products: Product[];
  batches: InventoryBatch[];
  movements: StockMovement[];
  bills: UploadedBill[];
  sales: Sale[];
  campaigns: Campaign[];
  combos?: ComboOffer[];
  orders?: CustomerOrder[];
  orderItems?: CustomerOrderItem[];
  reservations?: OrderReservation[];
  writeOffs?: WriteOffRecord[];
}
