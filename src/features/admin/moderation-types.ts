// Tipos da moderação (A02, A03, A04).
import type { Database } from '@/types/database';
import type { ReportReason } from '@/features/reports/types';

type Enums = Database['public']['Enums'];
export type ReportStatus = Enums['report_status'];
export type ReportResolution = Enums['report_resolution'];
export type SuspensionReason = Enums['suspension_reason'];
export type ModerationStatus = Enums['moderation_status'];
export type AdminStoreStatus = Extract<Enums['store_status'], 'approved' | 'suspended'>;
export type ReportTargetKind = 'product' | 'store' | 'order_store' | 'user' | 'review';
export type ModerationFilter = 'reported' | 'all' | 'hidden';

export interface ReportSummary {
  id: string;
  targetKind: ReportTargetKind;
  targetLabel: string;
  storeName: string | null;
  orderCode: string | null;
  reason: ReportReason;
  createdAt: string;
  resolutionCode: ReportResolution | null;
  resolvedAt: string | null;
}

export interface ReportDetail {
  id: string;
  targetKind: ReportTargetKind;
  targetLabel: string;
  productId: string | null;
  reviewId: string | null;
  store: { id: string; name: string; slug: string; status: Enums['store_status'] } | null;
  productStatus: ModerationStatus | null;
  review: { rating: number; comment: string | null; status: ModerationStatus } | null;
  order: { code: string; status: Enums['order_status'] } | null;
  reason: ReportReason;
  description: string | null;
  createdAt: string;
  status: ReportStatus;
  resolutionCode: ReportResolution | null;
  internalNote: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  othersOpen: number;
  contextOpen: number;
}

export interface ResolveReportInput {
  id: string;
  resolution: ReportResolution;
  ownerReason?: string;
  suspensionReason?: SuspensionReason;
  internalNote?: string;
}

export interface AdminStore {
  id: string;
  name: string;
  slug: string;
  ownerName: string;
  productsCount: number;
  orders30d: number;
  status: AdminStoreStatus;
  openReports: number;
}

export interface ModerationProduct {
  id: string;
  name: string;
  storeName: string;
  priceKz: number;
  moderationStatus: ModerationStatus;
  moderationReason: string | null;
  openReports: number;
  topReason: ReportReason | null;
}

export interface ModerationReview {
  id: string;
  rating: number;
  comment: string | null;
  storeName: string;
  createdAt: string;
  moderationStatus: ModerationStatus;
  moderationReason: string | null;
  openReports: number;
}

export interface ModerateInput {
  id: string;
  status: ModerationStatus;
  reason?: string;
  note?: string;
}

export interface SuspensionInput {
  storeId: string;
  suspended: boolean;
  reason?: SuspensionReason;
  note?: string;
  expectedStatus: AdminStoreStatus;
}
