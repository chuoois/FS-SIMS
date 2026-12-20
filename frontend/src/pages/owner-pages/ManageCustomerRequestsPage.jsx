// =========================================================
// ManageCustomerRequestsPage.jsx
// Quản lý Yêu Cầu Khách Hàng (Hàng Đặt Làm - Custom Requests) — dành cho Chủ xưởng (Owner)
// Chức năng:
// 1. Xem danh sách yêu cầu đặt đóng theo mẫu (CUSTOM) từ khách hàng
// 2. Tabs lọc theo trạng thái tuần tự chuẩn Design System FSSIMS
// 3. Tìm kiếm linh hoạt theo Mã yêu cầu, Tên khách hàng, Số điện thoại
// 4. Xem chi tiết yêu cầu, quy cách kỹ thuật & danh sách ảnh thiết kế
// 5. Chủ xưởng gửi ảnh bản vẽ thiết kế kỹ thuật và mô tả quy cách sang bộ phận Sales
// Chuẩn hóa 100% theo FSSIMS Design System (Xưởng sản xuất đồ gỗ nội thất)
// =========================================================

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ClipboardList,
  Search,
  RotateCw,
  Eye,
  Clock,
  CheckCircle2,
  XCircle,
  X,
  User,
  Phone,
  MapPin,
  Calendar,
  Package,
  AlertCircle,
  DollarSign,
  FileUp,
  ExternalLink,
  Image as ImageIcon,
  Send,
  Layers,
  Ban,
  AlertTriangle,
  Pencil,
  Save,
} from 'lucide-react';
import toast from 'react-hot-toast';

import {
  getRequests,
  getRequestById,
  getProductMetadata,
  deleteRequestDesignImage,
  submitRequestDesignAndQuote,
  updateRequestByOwner,
  cancelRequest,
} from '../../services/saleOrderService';
import {
  DesignGallery,
  isOwnerDesignImage,
  isPdfDesignUrl,
} from '../../components/common/DesignGallery';
import { TablePagination } from '../../components/common/TablePagination';
import { OrderRequestStatusBadge } from '../../components/common/StatusBadge';
import {
  formatVND as formatCurrency,
  formatDateVN as formatDate,
  formatDateTimeVN as formatDateTime,
} from '../../utils/formatters';

// ─── Hằng số ──────────────────────────────────────────────
const STATUSES = [
  'ALL',
  'DESIGNING',
  'DESIGNED',
  'CONFIRMED',
  'DRAFT',
  'CONVERTED',
  'REJECTED',
  'CANCELLED',
];

const OWNER_ALLOWED_STATUSES = [
  'DESIGNING',
  'DESIGNED',
  'CONFIRMED',
  'DRAFT',
  'CONVERTED',
  'CONTRACT_CREATED',
  'REJECTED',
  'CANCELLED',
];

const CANCELLABLE_STATUSES = ['DESIGNING', 'PENDING', 'REQUEST_CHANGE'];
const QUOTE_LOCKED_STATUSES = ['DRAFT', 'CONTRACT_CREATED', 'CONVERTED', 'REJECTED', 'CANCELLED'];
const FINALIZED_QUOTE_STATUSES = ['CONFIRMED', 'DRAFT', 'CONTRACT_CREATED', 'CONVERTED'];

function canOwnerCancelRequest(req) {
  if (!req || !CANCELLABLE_STATUSES.includes(req.status)) return false;
  if (req.quotedAt) return false;
  if (req.contract && req.contract.status !== 'CANCELLED') return false;
  return true;
}

const SEARCH_BY_OPTIONS = [
  { value: 'ALL', label: 'Tất cả tiêu chí' },
  { value: 'REQUEST_CODE', label: 'Mã yêu cầu' },
  { value: 'CUSTOMER_NAME', label: 'Tên khách hàng' },
  { value: 'PHONE', label: 'Số điện thoại' },
];

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

// ─── Đếm số ảnh bản vẽ thiết kế của Chủ xưởng (loại trừ ảnh mẫu khách gửi) ─
function countOwnerDesignImages(req) {
  if (!req) return 0;
  const generalCnt = (req.images || []).filter((img) => isOwnerDesignImage(img)).length;
  const itemsCnt = (req.items || []).reduce(
    (sum, it) => sum + (it.images || []).filter((img) => isOwnerDesignImage(img)).length,
    0
  );
  return generalCnt + itemsCnt;
}

// ─── Huy hiệu trạng thái bản thiết kế (đếm ảnh bản vẽ xưởng) ─
function DesignStatusBadge({ count = 0 }) {
  if (count > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
        <span>Đã có {count} bản vẽ</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600 border border-stone-200">
      <Clock className="h-3.5 w-3.5 text-stone-400" />
      <span>Chưa có bản vẽ</span>
    </span>
  );
}

const INLINE_PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;
const INLINE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inlineInputClass =
  'w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[var(--text-xs)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] disabled:bg-[var(--color-surface-muted)] disabled:opacity-70';

function buildInlineEditForm(reqData) {
  const itemsByKey = {};
  (reqData?.items || []).forEach((it, idx) => {
    const key = String(it.requestItemId || idx);
    itemsByKey[key] = {
      requestItemId: it.requestItemId || null,
      itemName: it.itemName || '',
      categoryId: it.categoryId ? String(it.categoryId) : '',
      roomId: it.roomId ? String(it.roomId) : '',
      materialId: it.materialId ? String(it.materialId) : '',
      colorId: it.colorId ? String(it.colorId) : '',
      lengthCm:
        it.lengthCm !== null && it.lengthCm !== undefined && String(it.lengthCm) !== ''
          ? String(it.lengthCm)
          : '',
      widthCm:
        it.widthCm !== null && it.widthCm !== undefined && String(it.widthCm) !== ''
          ? String(it.widthCm)
          : '',
      heightCm:
        it.heightCm !== null && it.heightCm !== undefined && String(it.heightCm) !== ''
          ? String(it.heightCm)
          : '',
      quantity: String(Math.max(1, Number(it.quantity) || 1)),
      unitPrice:
        it.unitPrice !== null && it.unitPrice !== undefined && Number(it.unitPrice) > 0
          ? String(Math.round(Number(it.unitPrice)))
          : '',
      description: it.description || it.technicalNotes || '',
    };
  });

  return {
    contactName: reqData?.contactName || reqData?.customerName || '',
    contactPhone: reqData?.contactPhone || reqData?.customerPhone || '',
    contactEmail: reqData?.contactEmail || reqData?.customerEmail || '',
    deliveryAddress: reqData?.deliveryAddress || '',
    title: reqData?.title || '',
    expectedDate: reqData?.expectedDate ? String(reqData.expectedDate).slice(0, 10) : '',
    budgetMin:
      reqData?.budgetMin !== null && reqData?.budgetMin !== undefined && Number(reqData.budgetMin) > 0
        ? String(Math.round(Number(reqData.budgetMin)))
        : '',
    budgetMax:
      reqData?.budgetMax !== null && reqData?.budgetMax !== undefined && Number(reqData.budgetMax) > 0
        ? String(Math.round(Number(reqData.budgetMax)))
        : '',
    description: reqData?.description || '',
    staffNote: reqData?.staffNote || '',
    itemsByKey,
  };
}

// ─── Component Thẻ Bản Thiết Kế Cho Từng Sản Phẩm ────────────────
function ItemDesignCard({
  item,
  index,
  requestId,
  generalImages = [],
  metadata = { categories: [], rooms: [], materials: [], colors: [] },
  draft = null,
  readOnly = false,
  isPriceFinalized = false,
  isEditingInfo = false,
  editDraft = null,
  savingEdit = false,
  onEditDraftChange,
  onDraftChange,
  onUpdated,
}) {
  const [deletingImageId, setDeletingImageId] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const fileInputRef = useRef(null);

  const description = draft?.description ?? item.description ?? '';
  const selectedFile = draft?.selectedFile ?? null;
  const filePreview = draft?.filePreview ?? null;

  const itemImages = (item.images || [])
    .map((img) =>
      typeof img === 'string'
        ? { imageUrl: img }
        : {
          ...img,
          imageId: img?.imageId || img?.requestImageId || img?.request_image_id || null,
          requestImageId: img?.requestImageId || img?.request_image_id || img?.imageId || null,
          imageUrl: img?.imageUrl || img?.image_url || img?.url || '',
          isOwnerDesign:
            img?.isOwnerDesign ??
            (img?.imageType === 'OWNER_DESIGN' ||
              String(img?.image_type || '').toUpperCase() === 'DESIGN'),
        }
    )
    .filter((img) => img?.imageUrl);

  const directCustomerImages = itemImages.filter((img) => !isOwnerDesignImage(img));
  const ownerImages = itemImages.filter((img) => isOwnerDesignImage(img));
  const displaySavedImages = ownerImages;
  const latestSavedImage = displaySavedImages[displaySavedImages.length - 1] || null;
  const justSent = isPriceFinalized && ownerImages.length > 0 && !selectedFile;

  // Nếu sản phẩm không có ảnh mẫu riêng, lấy ảnh tham khảo chung của yêu cầu
  const customerImages =
    directCustomerImages.length > 0
      ? directCustomerImages
      : (generalImages || [])
        .map((img) => (typeof img === 'string' ? { imageUrl: img } : img))
        .filter((img) => img?.imageUrl && !isOwnerDesignImage(img));

  const handleClearSelectedFile = () => {
    if (filePreview && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(filePreview);
    }
    if (onDraftChange) {
      onDraftChange({ selectedFile: null, filePreview: null });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      toast.error('Kích thước file không được vượt quá 20MB.');
      return;
    }

    setSubmitError('');
    if (filePreview && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(filePreview);
    }
    const nextPreview =
      file.type.startsWith('image/') &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : null;

    if (onDraftChange) {
      onDraftChange({ selectedFile: file, filePreview: nextPreview });
    }
  };

  const handleDeleteOwnerImage = async (img) => {
    const imgId = img?.imageId || img?.requestImageId;
    if (!imgId || deletingImageId) return;

    setDeletingImageId(imgId);
    setSubmitError('');
    try {
      const res = await deleteRequestDesignImage(requestId, imgId);
      toast.success('Đã xóa bản vẽ thiết kế khỏi hồ sơ.');
      if (onUpdated) await onUpdated(res?.data, { preserveDrafts: true });
    } catch (err) {
      const msg = err?.response?.data?.message || 'Lỗi khi xóa bản vẽ thiết kế.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setDeletingImageId(null);
    }
  };

  const isUsingGeneral = directCustomerImages.length === 0 && customerImages.length > 0;
  const totalOwnerAndPending = ownerImages.length + (selectedFile ? 1 : 0);

  const categoryObj = (metadata?.categories || []).find(
    (c) => String(c.categoryId) === String(item.categoryId)
  );
  const roomObj = (metadata?.rooms || []).find(
    (r) => String(r.roomId) === String(item.roomId)
  );
  const materialObj = (metadata?.materials || []).find(
    (m) => String(m.materialId) === String(item.materialId)
  );
  const colorObj = (metadata?.colors || []).find(
    (c) => String(c.colorId) === String(item.colorId)
  );
  const selectedEditColorObj = isEditingInfo && editDraft?.colorId
    ? (metadata?.colors || []).find((c) => String(c.colorId) === String(editDraft.colorId))
    : null;
  const categoryLabel = item.categoryName || categoryObj?.categoryName || '';
  const roomLabel = item.roomName || roomObj?.roomName || '';
  const materialLabel = item.materialName || materialObj?.materialName || '';
  const colorLabel = item.colorName || colorObj?.colorName || '';
  const colorHex = item.colorHex || colorObj?.hexValue || '';
  const hasAnyAttribute = Boolean(categoryLabel || roomLabel || materialLabel || colorLabel);

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-3.5 transition hover:border-amber-400">
      {/* Header sản phẩm */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between pb-3 border-b border-stone-100">
        <div className="flex items-start gap-2.5 flex-1 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-100 font-mono text-xs font-semibold text-stone-700 mt-0.5">
            #{index + 1}
          </div>
          <div className="flex-1 min-w-0">
            {isEditingInfo && editDraft ? (
              <div className="space-y-2.5">
                <div>
                  <label htmlFor={`inline-item-name-${item.requestItemId || index}`} className="sr-only">
                    Tên sản phẩm #{index + 1}
                  </label>
                  <input
                    id={`inline-item-name-${item.requestItemId || index}`}
                    type="text"
                    maxLength={200}
                    value={editDraft.itemName}
                    onChange={(e) => onEditDraftChange && onEditDraftChange({ itemName: e.target.value })}
                    disabled={savingEdit}
                    placeholder="Tên sản phẩm"
                    className={`${inlineInputClass} font-semibold`}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div>
                    <label
                      htmlFor={`inline-item-len-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Dài (cm)
                    </label>
                    <input
                      id={`inline-item-len-${item.requestItemId || index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={editDraft.lengthCm}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ lengthCm: e.target.value })}
                      disabled={savingEdit}
                      placeholder="cm"
                      className={`${inlineInputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`inline-item-wid-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Rộng (cm)
                    </label>
                    <input
                      id={`inline-item-wid-${item.requestItemId || index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={editDraft.widthCm}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ widthCm: e.target.value })}
                      disabled={savingEdit}
                      placeholder="cm"
                      className={`${inlineInputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`inline-item-hei-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Cao (cm)
                    </label>
                    <input
                      id={`inline-item-hei-${item.requestItemId || index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={editDraft.heightCm}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ heightCm: e.target.value })}
                      disabled={savingEdit}
                      placeholder="cm"
                      className={`${inlineInputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`inline-item-qty-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Số lượng
                    </label>
                    <input
                      id={`inline-item-qty-${item.requestItemId || index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={editDraft.quantity}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ quantity: e.target.value })}
                      disabled={savingEdit}
                      className={`${inlineInputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label
                      htmlFor={`inline-item-price-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      {isPriceFinalized ? 'Đơn giá chốt' : 'Đơn giá dự kiến'}
                    </label>
                    <input
                      id={`inline-item-price-${item.requestItemId || index}`}
                      type="number"
                      min="0"
                      step="50000"
                      value={editDraft.unitPrice}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ unitPrice: e.target.value })}
                      disabled={savingEdit}
                      placeholder="VNĐ"
                      className={`${inlineInputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div>
                    <label
                      htmlFor={`inline-item-cat-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Danh mục
                    </label>
                    <select
                      id={`inline-item-cat-${item.requestItemId || index}`}
                      value={editDraft.categoryId}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ categoryId: e.target.value })}
                      disabled={savingEdit}
                      className={inlineInputClass}
                    >
                      <option value="">-- Chọn danh mục --</option>
                      {(metadata?.categories || []).map((c) => (
                        <option key={c.categoryId} value={String(c.categoryId)}>
                          {c.categoryName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`inline-item-room-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Không gian phòng
                    </label>
                    <select
                      id={`inline-item-room-${item.requestItemId || index}`}
                      value={editDraft.roomId}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ roomId: e.target.value })}
                      disabled={savingEdit}
                      className={inlineInputClass}
                    >
                      <option value="">-- Chọn phòng --</option>
                      {(metadata?.rooms || []).map((r) => (
                        <option key={r.roomId} value={String(r.roomId)}>
                          {r.roomName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`inline-item-mat-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Chất liệu gỗ
                    </label>
                    <select
                      id={`inline-item-mat-${item.requestItemId || index}`}
                      value={editDraft.materialId}
                      onChange={(e) => onEditDraftChange && onEditDraftChange({ materialId: e.target.value })}
                      disabled={savingEdit}
                      className={inlineInputClass}
                    >
                      <option value="">-- Chọn chất liệu --</option>
                      {(metadata?.materials || []).map((m) => (
                        <option key={m.materialId} value={String(m.materialId)}>
                          {m.materialName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`inline-item-col-${item.requestItemId || index}`}
                      className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5"
                    >
                      Màu sắc
                    </label>
                    <div className="flex items-center gap-1.5">
                      {selectedEditColorObj?.hexValue && (
                        <span
                          className="h-5 w-5 shrink-0 rounded-full border border-[var(--color-border)]"
                          style={{ backgroundColor: selectedEditColorObj.hexValue }}
                          title={selectedEditColorObj.colorName}
                          aria-hidden="true"
                        />
                      )}
                      <select
                        id={`inline-item-col-${item.requestItemId || index}`}
                        value={editDraft.colorId}
                        onChange={(e) => onEditDraftChange && onEditDraftChange({ colorId: e.target.value })}
                        disabled={savingEdit}
                        className={inlineInputClass}
                      >
                        <option value="">-- Chọn màu sắc --</option>
                        {(metadata?.colors || []).map((c) => (
                          <option key={c.colorId} value={String(c.colorId)}>
                            {c.colorName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <h4 className="font-semibold text-xs text-stone-900">{item.itemName}</h4>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 mt-0.5">
                  <span>
                    Kích thước:{' '}
                    <strong className="font-mono text-stone-700">
                      {item.lengthCm && item.widthCm && item.heightCm
                        ? `${item.lengthCm} × ${item.widthCm} × ${item.heightCm} cm`
                        : 'Theo thiết kế'}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Số lượng: <strong className="font-mono text-stone-700">{item.quantity}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    {isPriceFinalized ? 'Đơn giá chốt:' : 'Đơn giá dự kiến:'}{' '}
                    <strong className={`font-mono ${Number(item.unitPrice) > 0 ? 'text-amber-900' : 'text-stone-500 font-medium'}`}>
                      {Number(item.unitPrice) > 0 ? formatCurrency(item.unitPrice) : 'Chờ báo giá'}
                    </strong>
                  </span>
                </div>
                {hasAnyAttribute && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)] mt-1">
                    {categoryLabel && (
                      <span>
                        Danh mục: <strong className="font-medium text-[var(--color-text)]">{categoryLabel}</strong>
                      </span>
                    )}
                    {roomLabel && (
                      <span>
                        Phòng: <strong className="font-medium text-[var(--color-text)]">{roomLabel}</strong>
                      </span>
                    )}
                    {materialLabel && (
                      <span>
                        Chất liệu: <strong className="font-medium text-[var(--color-text)]">{materialLabel}</strong>
                      </span>
                    )}
                    {colorLabel && (
                      <span className="inline-flex items-center gap-1.5">
                        <span>Màu sắc:</span>
                        {colorHex && (
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-[var(--color-border)] shrink-0"
                            style={{ backgroundColor: colorHex }}
                            aria-hidden="true"
                          />
                        )}
                        <strong className="font-medium text-[var(--color-text)]">{colorLabel}</strong>
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {!isEditingInfo && (
          <div className="flex items-center shrink-0 self-start">
            {totalOwnerAndPending > 0 ? (
              <span key="item-has-images" className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  {ownerImages.length > 0
                    ? `Đã có ${ownerImages.length} bản vẽ`
                    : 'Đã chọn bản vẽ chờ gửi'}
                </span>
              </span>
            ) : (
              <span key="item-no-images" className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600 border border-stone-200">
                <Clock className="h-3.5 w-3.5 text-stone-400" />
                <span>Chưa có bản vẽ</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Mô tả từ khách hàng cho món này (hiển thị & chỉnh sửa đúng 1 chỗ, không lặp ở khung tải bản vẽ) */}
      {isEditingInfo && editDraft ? (
        <div className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 text-xs text-stone-700 space-y-1">
          <label
            htmlFor={`inline-item-desc-${item.requestItemId || index}`}
            className="font-semibold text-stone-800 block"
          >
            Mô tả từ khách hàng:
          </label>
          <textarea
            id={`inline-item-desc-${item.requestItemId || index}`}
            rows={2}
            maxLength={500}
            value={editDraft.description}
            onChange={(e) => onEditDraftChange && onEditDraftChange({ description: e.target.value })}
            disabled={savingEdit}
            placeholder="Nhập mô tả yêu cầu của khách hàng cho sản phẩm này..."
            className={inlineInputClass}
          />
        </div>
      ) : item.description ? (
        <div className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 text-xs text-stone-700">
          <span className="font-semibold text-stone-800 block mb-0.5">Mô tả từ khách hàng:</span>
          <p className="whitespace-pre-line">{item.description}</p>
        </div>
      ) : !readOnly ? (
        <div className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 text-xs text-stone-700 space-y-1">
          <label
            htmlFor={`item-description-${item.requestItemId || index}`}
            className="font-semibold text-stone-800 block"
          >
            Mô tả từ khách hàng: <span className="text-rose-600">*</span>
          </label>
          <textarea
            id={`item-description-${item.requestItemId || index}`}
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => onDraftChange && onDraftChange({ description: e.target.value })}
            placeholder="Chưa có mô tả từ khách hàng. Nhập bổ sung trước khi gửi sang Sales..."
            className={inlineInputClass}
          />
        </div>
      ) : null}

      {/* ── Khối đối chiếu: Ảnh của khách vs Bản vẽ của Chủ xưởng ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Khối 1: Ảnh mẫu tham khảo do khách hàng gửi */}
        <div className="rounded-lg border border-stone-200 bg-stone-50/50 p-3 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-1.5 border-b border-stone-200">
              <div className="flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-stone-600" />
                <h5 className="text-[11px] font-semibold text-stone-800 uppercase tracking-wide">
                  Ảnh mẫu khách gửi
                </h5>
              </div>
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                {customerImages.length} ảnh
              </span>
            </div>

            <DesignGallery
              images={customerImages}
              badgeText={isUsingGeneral ? 'Khách gửi (Ảnh chung)' : 'Khách gửi'}
              badgeClassName="bg-stone-800/90"
              borderClassName="border-stone-200 hover:border-stone-400"
              emptyText="Khách hàng không đính kèm ảnh mẫu tham khảo."
              emptyClassName="rounded-lg border border-dashed border-stone-200 bg-stone-50 p-3 text-center text-[11px] text-stone-500 mt-2"
            />
          </div>
          <p className="text-[11px] text-stone-500 italic mt-1">
            Dùng làm tư liệu tham khảo yêu cầu thực tế của khách hàng.
          </p>
        </div>

        {/* Khối 2: Bản vẽ kỹ thuật thiết kế của Chủ xưởng */}
        <div className="rounded-lg border border-amber-200 bg-amber-50/30 p-3 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-1.5 border-b border-amber-200">
              <div className="flex items-center gap-1.5">
                <FileUp className="h-3.5 w-3.5 text-amber-800" />
                <h5 className="text-[11px] font-semibold text-amber-900 uppercase tracking-wide">
                  Bản vẽ thiết kế của xưởng
                </h5>
              </div>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                {ownerImages.length} bản vẽ
              </span>
            </div>

            <DesignGallery
              images={ownerImages}
              badgeText="Bản vẽ xưởng"
              badgeClassName="bg-amber-900/90"
              borderClassName="border-amber-200 hover:border-amber-400"
              emptyText="Chưa có bản vẽ xưởng cho món này. Hãy tải ảnh bản vẽ ở biểu mẫu phía dưới."
              emptyClassName="rounded-lg border border-dashed border-amber-200 bg-amber-50/50 p-3 text-center text-[11px] text-amber-700 mt-2"
              onDelete={readOnly ? undefined : handleDeleteOwnerImage}
              deletingImageId={deletingImageId}
            />
          </div>
          <p className="text-[11px] text-amber-800 italic mt-1">
            Bản vẽ đã gửi được lưu giữ tại đây để Chủ xưởng & Sales cùng theo dõi.
          </p>
        </div>
      </div>

      {/* Khối tải bản vẽ kỹ thuật mới cho món (gửi chung qua 1 nút ở cuối) */}
      {!readOnly && (
        <div className="rounded-lg bg-stone-50 p-3.5 border border-stone-200 space-y-3">
          <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
            <FileUp className="h-4 w-4 text-stone-600" />
            Tải ảnh bản vẽ kỹ thuật mới:
          </p>

          <div>
            <label
              htmlFor={`design-file-${item.requestItemId || index}`}
              className="block text-xs font-medium text-stone-700 mb-1"
            >
              Chọn ảnh bản vẽ kỹ thuật / phối cảnh (JPG, PNG, PDF tối đa 20MB){' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              id={`design-file-${item.requestItemId || index}`}
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf"
              onChange={handleFileChange}
              className="w-full text-xs text-stone-500 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-stone-300 file:text-xs file:font-medium file:bg-white file:text-stone-700 hover:file:bg-stone-50 cursor-pointer"
            />
            {selectedFile && (
              <div className="mt-2 rounded-lg border border-stone-200 bg-white p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-stone-800 truncate">
                    Ảnh mới chuẩn bị gửi: {selectedFile.name}
                  </p>
                  <button
                    type="button"
                    onClick={handleClearSelectedFile}
                    className="text-[11px] font-medium text-stone-500 hover:text-stone-800 underline shrink-0"
                  >
                    Bỏ chọn
                  </button>
                </div>
                {filePreview && (
                  <img
                    src={filePreview}
                    alt={`Xem trước bản vẽ ${item.itemName}`}
                    className="h-24 w-auto max-w-full rounded border border-stone-200 object-contain"
                  />
                )}
              </div>
            )}
            {displaySavedImages.length > 0 && (
              <div className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50/75 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {justSent
                      ? 'Đã gửi sang Sales & lưu giữ bản vẽ:'
                      : `Bản vẽ đã gửi sang Sales (${displaySavedImages.length}):`}
                  </span>
                  {latestSavedImage?.imageUrl && (
                    <a
                      href={latestSavedImage.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-medium text-emerald-700 hover:underline inline-flex items-center gap-0.5 shrink-0"
                    >
                      <ExternalLink className="h-3 w-3" /> Mở lớn
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {displaySavedImages.map((img, imgIdx) => {
                    const imgId = img.imageId || img.requestImageId || imgIdx;
                    const isPdf = isPdfDesignUrl(img.imageUrl);
                    const isLatest = imgIdx === displaySavedImages.length - 1;
                    return (
                      <div
                        key={imgId}
                        className={`rounded-lg border bg-white p-1 ${isLatest ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-stone-200'
                          }`}
                      >
                        <a href={img.imageUrl} target="_blank" rel="noreferrer" className="block">
                          {isPdf ? (
                            <div className="flex h-16 w-16 flex-col items-center justify-center rounded bg-stone-50 text-[10px] font-semibold text-stone-700">
                              <ExternalLink className="h-4 w-4 text-rose-600 mb-1" />
                              PDF #{imgIdx + 1}
                            </div>
                          ) : (
                            <img
                              src={img.imageUrl}
                              alt={`Bản vẽ ${imgIdx + 1}`}
                              className="h-16 w-16 rounded object-cover"
                            />
                          )}
                        </a>
                        {isLatest && (
                          <span className="mt-0.5 block text-center text-[10px] font-semibold text-emerald-700">
                            Mới nhất
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {submitError && (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Dialog xác nhận Hủy yêu cầu khách hàng ──────────────────
function CancelRequestConfirmDialog({ request, loading, onConfirm, onClose }) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    setReason('');
  }, [request?.requestId]);

  useEffect(() => {
    if (!request) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [request, loading, onClose]);

  if (!request) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    onConfirm(reason);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-request-dialog-title"
    >
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md rounded-xl bg-white shadow-xl border border-stone-200 overflow-hidden"
      >
        <div className="flex items-start justify-between border-b border-stone-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-rose-100 p-2 text-rose-700 shrink-0">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="cancel-request-dialog-title"
                className="text-base font-bold text-stone-900"
              >
                Xác nhận hủy yêu cầu khách hàng
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Mã yêu cầu:{' '}
                <span className="font-mono font-semibold text-amber-900">
                  #{request.requestCode}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            aria-label="Đóng hộp thoại hủy yêu cầu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 space-y-1.5 text-stone-700">
            <p>
              Bạn có chắc chắn muốn hủy yêu cầu{' '}
              <strong className="font-mono text-rose-800">{request.requestCode}</strong> của khách hàng{' '}
              <strong className="text-stone-900">
                {request.customerName || request.contactName || 'khách vãng lai'}
              </strong>
              ?
            </p>
            <p className="text-stone-600">
              Trạng thái yêu cầu sẽ chuyển sang Đã hủy và không thể hoàn tác.
            </p>
          </div>

          <div>
            <label
              htmlFor="cancel-request-reason"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              Lý do hủy yêu cầu (không bắt buộc)
            </label>
            <textarea
              id="cancel-request-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={loading}
              placeholder="Ví dụ: Khách hàng thay đổi nhu cầu hoặc xưởng không đáp ứng quy cách..."
              className="w-full rounded-lg border border-stone-300 p-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 disabled:bg-stone-50"
            />
            <div className="mt-1 text-right text-[11px] font-mono text-stone-400">
              {reason.length}/500
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-stone-200 bg-stone-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            Không hủy
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
          >
            {loading ? (
              <RotateCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Ban className="h-3.5 w-3.5" />
            )}
            <span>{loading ? 'Đang hủy...' : 'Xác nhận hủy'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Khối Chốt Giá Cuối Cùng & Nút Gửi Duy Nhất Sang Sales ────
function FinalQuoteSection({
  detail,
  requestId,
  designDrafts = {},
  onUpdated,
}) {
  const items = detail?.items || [];
  const isLocked = QUOTE_LOCKED_STATUSES.includes(detail?.status);
  const isFinalized = Boolean(
    detail?.quotedAt || FINALIZED_QUOTE_STATUSES.includes(detail?.status)
  );

  const buildInitialPrices = useCallback((itemList) => {
    const map = {};
    (itemList || []).forEach((it, idx) => {
      const key = String(it.requestItemId || idx);
      const val = Number(it.unitPrice);
      map[key] = Number.isFinite(val) && val > 0 ? String(Math.round(val)) : '';
    });
    return map;
  }, []);

  const [pricesByItem, setPricesByItem] = useState(() => buildInitialPrices(items));
  const [note, setNote] = useState(detail?.staffNote || '');
  const [submitting, setSubmitting] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  useEffect(() => {
    setPricesByItem(buildInitialPrices(detail?.items || []));
    setNote(detail?.staffNote || '');
    setQuoteError('');
  }, [detail?.requestId, detail?.status, detail?.quotedAt, detail?.quotedPrice, detail?.staffNote, detail?.updatedAt, detail?.items, buildInitialPrices]);

  const computedTotal = useMemo(() => {
    return items.reduce((sum, it, idx) => {
      const key = String(it.requestItemId || idx);
      const raw = pricesByItem[key];
      const price = raw !== undefined && raw !== '' ? Math.max(0, Number(raw) || 0) : 0;
      const qty = Math.max(1, Number(it.quantity) || 1);
      return sum + Math.round(price) * qty;
    }, 0);
  }, [items, pricesByItem]);

  const displayFinalTotal =
    isLocked && Number(detail?.quotedPrice) > 0
      ? Number(detail.quotedPrice)
      : computedTotal;

  const completeness = useMemo(() => {
    if (items.length === 0) {
      return { totalCount: 0, completeCount: 0, missingItems: [], allComplete: false };
    }
    const missingItems = [];
    let completeCount = 0;

    items.forEach((it, idx) => {
      const key = String(it.requestItemId || idx);
      const savedDesignCount = (it.images || []).filter((img) => isOwnerDesignImage(img)).length;
      const stagedFile = designDrafts[key]?.selectedFile;
      const hasDrawing = savedDesignCount > 0 || Boolean(stagedFile);
      const descVal = designDrafts[key]?.description ?? it.description ?? '';
      const hasDescription = Boolean(String(descVal).trim());
      const parsedPrice = Number(pricesByItem[key]);
      const hasPrice = Number.isFinite(parsedPrice) && parsedPrice > 0;

      const missing = [];
      if (!hasDrawing) missing.push('bản vẽ');
      if (!hasDescription) missing.push('mô tả quy cách');
      if (!hasPrice) missing.push('đơn giá');

      if (missing.length === 0) {
        completeCount += 1;
      } else {
        missingItems.push({ index: idx + 1, itemName: it.itemName, missing });
      }
    });

    return {
      totalCount: items.length,
      completeCount,
      missingItems,
      allComplete: completeCount === items.length,
    };
  }, [items, designDrafts, pricesByItem]);

  const isSentToSales = Boolean(
    detail && (detail.status === 'CONFIRMED' || (detail.quotedAt && completeness.totalCount > 0))
  );

  const handlePriceChange = (requestItemId, value) => {
    setQuoteError('');
    setPricesByItem((prev) => ({
      ...prev,
      [String(requestItemId)]: value,
    }));
  };

  const handleSubmitQuote = async (e) => {
    e.preventDefault();
    if (submitting || isLocked) return;

    if (!completeness.allComplete) {
      const first = completeness.missingItems[0];
      const msg = first
        ? `Vui lòng điền đủ thông tin trước khi gửi (${first.itemName}: thiếu ${first.missing.join(', ')}).`
        : 'Vui lòng điền đầy đủ bản vẽ, quy cách và đơn giá cho tất cả sản phẩm.';
      setQuoteError(msg);
      toast.error(msg);
      return;
    }

    const payloadItems = [];
    const fileItemIds = [];
    const filesToUpload = [];

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const key = String(it.requestItemId || i);
      const raw = pricesByItem[key];
      const parsed = Number(raw);
      if (raw === undefined || raw === '' || !Number.isFinite(parsed) || parsed <= 0) {
        const msg = `Vui lòng nhập đơn giá chốt (> 0 VNĐ) cho "${it.itemName}".`;
        setQuoteError(msg);
        toast.error(msg);
        return;
      }
      if (Math.round(parsed) > 2000000000) {
        const msg = `Đơn giá chốt cho "${it.itemName}" vượt quá giới hạn 2.000.000.000 VNĐ.`;
        setQuoteError(msg);
        toast.error(msg);
        return;
      }

      const desc = String(designDrafts[key]?.description ?? it.description ?? '').trim();
      payloadItems.push({
        requestItemId: it.requestItemId,
        description: desc,
        unitPrice: Math.round(parsed),
      });

      const stagedFile = designDrafts[key]?.selectedFile;
      if (stagedFile) {
        filesToUpload.push(stagedFile);
        fileItemIds.push(it.requestItemId);
      }
    }

    const formData = new FormData();
    formData.append('items', JSON.stringify(payloadItems));
    formData.append('note', note.trim());
    if (filesToUpload.length > 0) {
      formData.append('file_item_ids', JSON.stringify(fileItemIds));
      filesToUpload.forEach((file) => {
        formData.append('design_files', file);
      });
    }

    setSubmitting(true);
    setQuoteError('');
    try {
      const res = await submitRequestDesignAndQuote(requestId, formData);
      toast.success(
        isSentToSales
          ? `Đã cập nhật thiết kế & giá chốt cho #${detail.requestCode}.`
          : `Đã gửi thiết kế & chốt giá cho #${detail.requestCode} sang Sales thành công!`
      );
      if (onUpdated) await onUpdated(res?.data, { preserveDrafts: false });
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        'Không thể gửi thiết kế và chốt giá cho yêu cầu.';
      setQuoteError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmitQuote}
      className="rounded-lg border border-stone-200 bg-white p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
            <DollarSign className="h-4 w-4 text-amber-800" aria-hidden="true" />
            Chốt giá cuối cùng sau khi làm việc với khách
          </h3>
          {(detail?.budgetMin || detail?.budgetMax) && (
            <p className="mt-1 text-[11px] text-stone-500">
              Ngân sách khách dự kiến:{' '}
              <span className="font-mono font-semibold text-stone-700">
                {detail.budgetMin && detail.budgetMax
                  ? `${formatCurrency(detail.budgetMin)} – ${formatCurrency(detail.budgetMax)}`
                  : detail.budgetMin
                    ? `Từ ${formatCurrency(detail.budgetMin)}`
                    : `Đến ${formatCurrency(detail.budgetMax)}`}
              </span>
            </p>
          )}
        </div>

        {isSentToSales ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>
              {detail?.quotedAt
                ? `Đã gửi sang Sales lúc ${formatDateTime(detail.quotedAt)}`
                : 'Đã gửi thiết kế & chốt giá sang Sales'}
            </span>
          </span>
        ) : completeness.allComplete ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>Đủ thông tin — Sẵn sàng gửi sang Sales</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
            <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            <span>Chưa gửi sang Sales ({completeness.completeCount}/{completeness.totalCount} món đủ)</span>
          </span>
        )}
      </div>

      {!isLocked && completeness.totalCount > 0 && (
        completeness.allComplete ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Đã điền đủ bản vẽ, quy cách và đơn giá cho{' '}
              <strong>
                {completeness.completeCount}/{completeness.totalCount}
              </strong>{' '}
              sản phẩm — Sẵn sàng gửi sang Sales.
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                Cần điền đủ bản vẽ, quy cách và đơn giá cho tất cả sản phẩm trước khi gửi (
                {completeness.completeCount}/{completeness.totalCount} đạt):
              </span>
            </p>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {completeness.missingItems.map((mi) => (
                <li key={mi.index}>
                  <span className="font-medium">
                    #{mi.index} {mi.itemName}:
                  </span>{' '}
                  thiếu {mi.missing.join(', ')}
                </li>
              ))}
            </ul>
          </div>
        )
      )}

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-stone-200">
          <table className="min-w-full divide-y divide-stone-200 text-xs">
            <thead className="bg-stone-50 text-stone-600">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Sản phẩm
                </th>
                <th scope="col" className="px-3 py-2 text-center font-semibold w-16">
                  SL
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold w-48">
                  Đơn giá chốt (VNĐ) <span className="text-rose-600">*</span>
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold w-36">
                  Thành tiền
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white">
              {items.map((it, idx) => {
                const key = String(it.requestItemId || idx);
                const qty = Math.max(1, Number(it.quantity) || 1);
                const rawVal = pricesByItem[key] ?? '';
                const numericVal = rawVal !== '' ? Math.max(0, Number(rawVal) || 0) : 0;
                const lineSubtotal = Math.round(numericVal) * qty;
                const initialEstimate = Number(it.unitPrice) || 0;

                return (
                  <tr key={it.requestItemId || idx}>
                    <td className="px-3 py-2.5 align-top">
                      <p className="font-medium text-stone-900">{it.itemName}</p>
                      {!isFinalized && initialEstimate > 0 && (
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          Tạm tính ban đầu:{' '}
                          <span className="font-mono">{formatCurrency(initialEstimate)}</span>
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center align-top font-mono font-semibold text-stone-800">
                      {qty}
                    </td>
                    <td className="px-3 py-2.5 text-right align-top">
                      {isLocked ? (
                        <span className="font-mono font-semibold text-stone-900">
                          {numericVal > 0 ? formatCurrency(numericVal) : '—'}
                        </span>
                      ) : (
                        <>
                          <label htmlFor={`quote-unit-price-${key}`} className="sr-only">
                            Đơn giá chốt cho {it.itemName}
                          </label>
                          <input
                            id={`quote-unit-price-${key}`}
                            type="number"
                            min="0"
                            step="50000"
                            value={rawVal}
                            onChange={(e) => handlePriceChange(it.requestItemId || idx, e.target.value)}
                            placeholder="Nhập đơn giá"
                            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
                          />
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right align-top font-mono font-semibold text-stone-900">
                      {lineSubtotal > 0 ? formatCurrency(lineSubtotal) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {!isLocked ? (
        <div>
          <label htmlFor="quote-staff-note" className="block text-xs font-medium text-stone-700 mb-1">
            Ghi chú chốt giá với khách hàng (tùy chọn)
          </label>
          <textarea
            id="quote-staff-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: Đã trao đổi và thống nhất với khách về loại gỗ, phụ kiện và giá hoàn thiện cuối cùng."
            className="w-full rounded-lg border border-stone-300 p-2 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          />
        </div>
      ) : (
        detail?.staffNote && (
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-xs text-stone-700">
            <span className="font-semibold text-stone-800 block mb-0.5">Ghi chú chốt giá:</span>
            <p className="whitespace-pre-line">{detail.staffNote}</p>
          </div>
        )
      )}

      {quoteError && (
        <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{quoteError}</span>
        </div>
      )}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold text-stone-700">Tổng giá chốt cuối cùng:</span>
          <span className="font-mono text-sm font-bold text-amber-900">
            {displayFinalTotal > 0 ? formatCurrency(displayFinalTotal) : 'Chưa chốt'}
          </span>
        </div>

        {isLocked ? (
          <span className="text-[11px] font-medium text-stone-500">
            {['CONVERTED', 'DRAFT', 'CONTRACT_CREATED'].includes(detail?.status)
              ? 'Giá chốt đã được khóa theo hợp đồng.'
              : 'Yêu cầu đã kết thúc, không thể cập nhật giá.'}
          </span>
        ) : (
          <button
            type="submit"
            disabled={submitting || !completeness.allComplete}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-950 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            {submitting ? (
              <RotateCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? 'Đang gửi...'
                : isSentToSales
                  ? 'Cập nhật thiết kế & Giá chốt'
                  : 'Gửi thiết kế & Chốt giá sang Sales'}
            </span>
          </button>
        )}
      </div>
    </form>
  );
}

// ─── Detail Modal (Quản lý bản thiết kế từng sản phẩm + chỉnh sửa trực tiếp) ─────────
function RequestDetailModal({
  requestId,
  refreshKey = 0,
  disableEscape = false,
  onClose,
  onUpdated,
  onCancelRequest,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [metadata, setMetadata] = useState({
    categories: [],
    rooms: [],
    materials: [],
    colors: [],
  });
  const [designDrafts, setDesignDrafts] = useState({});
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [inlineForm, setInlineForm] = useState(null);
  const [savingInline, setSavingInline] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [inlineErrorTraceId, setInlineErrorTraceId] = useState('');

  const revokeDraftPreviews = useCallback((drafts) => {
    if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
    Object.values(drafts || {}).forEach((entry) => {
      if (entry?.filePreview) URL.revokeObjectURL(entry.filePreview);
    });
  }, []);

  const syncDesignDrafts = useCallback(
    (reqData, { preserveDrafts = false } = {}) => {
      if (!reqData) return;
      setDesignDrafts((prev) => {
        if (!preserveDrafts) {
          revokeDraftPreviews(prev);
        }
        const next = {};
        (reqData.items || []).forEach((it, idx) => {
          const key = String(it.requestItemId || idx);
          if (preserveDrafts && prev[key]) {
            next[key] = prev[key];
          } else {
            next[key] = {
              description: it.description || '',
              selectedFile: null,
              filePreview: null,
            };
          }
        });
        return next;
      });
    },
    [revokeDraftPreviews]
  );

  const handleDraftChange = useCallback((itemKey, patch) => {
    setDesignDrafts((prev) => ({
      ...prev,
      [itemKey]: {
        description: '',
        selectedFile: null,
        filePreview: null,
        ...(prev[itemKey] || {}),
        ...patch,
      },
    }));
  }, []);

  const refreshDetailSilently = useCallback(
    async ({ preserveDrafts = false } = {}) => {
      try {
        const res = await getRequestById(requestId);
        if (res?.data) {
          setDetail(res.data);
          syncDesignDrafts(res.data, { preserveDrafts });
        }
      } catch {
        // Giữ nguyên state hiện tại nếu tải lại ngầm thất bại
      }
    },
    [requestId, syncDesignDrafts]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getProductMetadata();
        if (cancelled) return;
        const raw = res?.data || res || {};
        setMetadata({
          categories: (raw.categories || []).map((c) => ({
            categoryId: c.categoryId ?? c.category_id,
            categoryName: c.categoryName ?? c.category_name ?? '',
          })),
          rooms: (raw.rooms || []).map((r) => ({
            roomId: r.roomId ?? r.room_id,
            roomName: r.roomName ?? r.room_name ?? '',
          })),
          materials: (raw.materials || []).map((m) => ({
            materialId: m.materialId ?? m.material_id,
            materialName: m.materialName ?? m.material_name ?? '',
          })),
          colors: (raw.colors || []).map((c) => ({
            colorId: c.colorId ?? c.color_id,
            colorName: c.colorName ?? c.color_name ?? '',
            hexValue: c.hexValue ?? c.hex_value ?? '',
          })),
        });
      } catch {
        // Bỏ qua nếu không tải được metadata
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await getRequestById(requestId);
        if (!cancelled) {
          setDetail(res.data);
          syncDesignDrafts(res.data, { preserveDrafts: false });
        }
      } catch {
        if (!cancelled) toast.error('Không tải được chi tiết yêu cầu.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestId, refreshKey, syncDesignDrafts]);

  const handleStartInlineEdit = () => {
    if (!detail || QUOTE_LOCKED_STATUSES.includes(detail.status)) return;
    setInlineForm(buildInlineEditForm(detail));
    setInlineError('');
    setInlineErrorTraceId('');
    setIsEditingInfo(true);
  };

  const handleCancelInlineEdit = () => {
    if (savingInline) return;
    setIsEditingInfo(false);
    setInlineForm(null);
    setInlineError('');
    setInlineErrorTraceId('');
  };

  const handleInlineFieldChange = (field, value) => {
    if (inlineError) setInlineError('');
    if (inlineErrorTraceId) setInlineErrorTraceId('');
    setInlineForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const handleInlineItemChange = (itemKey, patch) => {
    if (inlineError) setInlineError('');
    if (inlineErrorTraceId) setInlineErrorTraceId('');
    setInlineForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        itemsByKey: {
          ...prev.itemsByKey,
          [itemKey]: {
            ...(prev.itemsByKey[itemKey] || {}),
            ...patch,
          },
        },
      };
    });
  };

  const handleSaveInlineEdit = async () => {
    if (!detail || !inlineForm || savingInline) return;

    if (!inlineForm.contactName.trim() || inlineForm.contactName.trim().length < 2) {
      setInlineError('Họ tên khách hàng phải có ít nhất 2 ký tự.');
      return;
    }
    if (!INLINE_PHONE_REGEX.test(inlineForm.contactPhone.trim())) {
      setInlineError('Số điện thoại không hợp lệ (từ 7 đến 20 ký tự số).');
      return;
    }
    if (inlineForm.contactEmail.trim() && !INLINE_EMAIL_REGEX.test(inlineForm.contactEmail.trim())) {
      setInlineError('Địa chỉ email khách hàng không đúng định dạng.');
      return;
    }
    if (!inlineForm.title.trim()) {
      setInlineError('Tiêu đề đặt đóng là bắt buộc.');
      return;
    }

    const detailItems = detail.items || [];
    const payloadItems = [];
    for (let i = 0; i < detailItems.length; i++) {
      const it = detailItems[i];
      const key = String(it.requestItemId || i);
      const draftIt = inlineForm.itemsByKey[key] || {};
      const label = `Sản phẩm #${i + 1}`;

      if (!String(draftIt.itemName || '').trim()) {
        setInlineError(`Vui lòng nhập tên cho ${label}.`);
        return;
      }
      const qty = Number(draftIt.quantity);
      if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) {
        setInlineError(`Số lượng của ${label} phải là số nguyên lớn hơn 0.`);
        return;
      }
      for (const [val, fieldName] of [
        [draftIt.lengthCm, 'Chiều dài'],
        [draftIt.widthCm, 'Chiều rộng'],
        [draftIt.heightCm, 'Chiều cao'],
      ]) {
        if (val !== '' && val !== null && val !== undefined) {
          const n = Number(val);
          if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
            setInlineError(`${fieldName} (cm) của ${label} phải là số nguyên dương.`);
            return;
          }
        }
      }
      if (draftIt.unitPrice !== '' && draftIt.unitPrice !== null && draftIt.unitPrice !== undefined) {
        const p = Number(draftIt.unitPrice);
        if (!Number.isFinite(p) || p < 0) {
          setInlineError(`Đơn giá của ${label} phải là số không âm.`);
          return;
        }
      }

      payloadItems.push({
        requestItemId: draftIt.requestItemId || it.requestItemId || null,
        itemName: String(draftIt.itemName).trim(),
        categoryId: draftIt.categoryId ? Number(draftIt.categoryId) : null,
        roomId: draftIt.roomId ? Number(draftIt.roomId) : null,
        materialId: draftIt.materialId ? Number(draftIt.materialId) : null,
        colorId: draftIt.colorId ? Number(draftIt.colorId) : null,
        lengthCm: draftIt.lengthCm !== '' ? Number(draftIt.lengthCm) : null,
        widthCm: draftIt.widthCm !== '' ? Number(draftIt.widthCm) : null,
        heightCm: draftIt.heightCm !== '' ? Number(draftIt.heightCm) : null,
        quantity: qty,
        unitPrice: draftIt.unitPrice !== '' ? Math.round(Number(draftIt.unitPrice)) : null,
        description: String(draftIt.description || '').trim() || null,
      });
    }

    const payload = {
      contactName: inlineForm.contactName.trim(),
      contactPhone: inlineForm.contactPhone.trim(),
      contactEmail: inlineForm.contactEmail.trim() || null,
      deliveryAddress: inlineForm.deliveryAddress.trim() || null,
      title: inlineForm.title.trim(),
      expectedDate: inlineForm.expectedDate.trim() || null,
      budgetMin: detail.budgetMin ?? null,
      budgetMax: detail.budgetMax ?? null,
      description: detail.description || null,
      staffNote: detail.staffNote || null,
      items: payloadItems,
    };

    setSavingInline(true);
    setInlineError('');
    setInlineErrorTraceId('');
    try {
      const res = await updateRequestByOwner(requestId, payload);
      const updatedData = res?.data;
      toast.success(res?.message || 'Cập nhật thông tin chi tiết yêu cầu thành công.');
      if (updatedData) {
        setDetail(updatedData);
        syncDesignDrafts(updatedData, { preserveDrafts: false });
      }
      setIsEditingInfo(false);
      setInlineForm(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        'Không thể cập nhật thông tin yêu cầu. Vui lòng thử lại.';
      const traceId = err?.response?.data?.traceId || '';
      setInlineError(msg);
      setInlineErrorTraceId(traceId);
      toast.error(msg);
    } finally {
      setSavingInline(false);
    }
  };

  // Phím tắt Esc đóng Modal (hoặc thoát chế độ chỉnh sửa trực tiếp)
  useEffect(() => {
    if (disableEscape) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disableEscape, onClose]);

  const totalOwnerDesignImages = useMemo(() => countOwnerDesignImages(detail), [detail]);

  const isPriceFinalized = Boolean(
    detail && (detail.quotedAt || FINALIZED_QUOTE_STATUSES.includes(detail.status))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl bg-white shadow-xl border border-stone-200 my-8 flex flex-col">
        {/* Header modal */}
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold text-stone-900">
              Chi tiết yêu cầu đặt đóng
            </h2>
            {detail && (
              <span className="font-mono text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                #{detail.requestCode}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            aria-label="Đóng cửa sổ"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs text-stone-800">
          {loading ? (
            <div className="py-16 text-center text-stone-500">
              <RotateCw className="mx-auto h-6 w-6 animate-spin text-stone-400 mb-2" />
              <span>Đang tải thông tin chi tiết...</span>
            </div>
          ) : !detail ? (
            <div className="py-16 text-center text-rose-600 font-medium">
              Không tìm thấy yêu cầu này.
            </div>
          ) : (
            <>
              {/* Mã yêu cầu & Trạng thái */}
              <div className="flex items-center justify-between flex-wrap gap-2 p-3.5 rounded-lg border border-stone-200 bg-stone-50">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-stone-700">Trạng thái:</span>
                  <OrderRequestStatusBadge status={detail.status} />
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="font-mono text-stone-500 text-xs">
                    Ngày gửi: <span className="font-semibold text-stone-800">{formatDateTime(detail.createdAt || detail.createdate)}</span>
                  </div>
                  {!QUOTE_LOCKED_STATUSES.includes(detail.status) && (
                    isEditingInfo ? (
                      <>
                        <button
                          type="button"
                          onClick={handleCancelInlineEdit}
                          disabled={savingInline}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-[var(--text-xs)] font-medium text-[var(--color-text)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hủy</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveInlineEdit}
                          disabled={savingInline}
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3.5 py-1.5 text-[var(--text-xs)] font-semibold text-[var(--color-text-inverted)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] disabled:opacity-50"
                        >
                          {savingInline ? (
                            <RotateCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{savingInline ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStartInlineEdit}
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-[var(--text-xs)] font-medium text-[var(--color-text)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                        <span>Chỉnh sửa thông tin</span>
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Thông báo lỗi chỉnh sửa trực tiếp (RFC 7807) */}
              {isEditingInfo && inlineError && (
                <div
                  role="alert"
                  className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-[var(--text-xs)] text-[var(--color-danger)]"
                >
                  <div className="flex items-start gap-2 font-medium">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{inlineError}</span>
                  </div>
                  {inlineErrorTraceId && (
                    <span className="pl-6 font-mono text-[var(--text-xs)] opacity-80">
                      Mã tra cứu: {inlineErrorTraceId}
                    </span>
                  )}
                </div>
              )}

              {/* Thông báo khi yêu cầu đã hủy hoặc bị từ chối */}
              {(detail.status === 'CANCELLED' || detail.status === 'REJECTED') && (
                <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 space-y-1 text-xs text-rose-800">
                  <p className="font-semibold text-rose-900 flex items-center gap-1.5">
                    {detail.status === 'CANCELLED' ? (
                      <Ban className="h-4 w-4 text-rose-700 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-700 shrink-0" />
                    )}
                    <span>
                      {detail.status === 'CANCELLED'
                        ? 'Yêu cầu khách hàng này đã bị hủy.'
                        : 'Yêu cầu khách hàng này đã bị từ chối.'}
                    </span>
                  </p>
                  {detail.rejectReason && (
                    <p className="pl-5 text-rose-800">
                      <span className="font-semibold">
                        {detail.status === 'CANCELLED' ? 'Lý do hủy:' : 'Lý do từ chối:'}
                      </span>{' '}
                      {detail.rejectReason}
                    </p>
                  )}
                </div>
              )}

              {/* Thông tin khách hàng & Yêu cầu */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-stone-200 p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <User className="h-4 w-4 text-stone-600" /> Thông tin khách hàng
                  </h3>
                  {isEditingInfo && inlineForm ? (
                    <div className="space-y-2 text-xs">
                      <div>
                        <label htmlFor="inline-contact-name" className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                          Họ tên khách hàng *
                        </label>
                        <input
                          id="inline-contact-name"
                          type="text"
                          maxLength={150}
                          value={inlineForm.contactName}
                          onChange={(e) => handleInlineFieldChange('contactName', e.target.value)}
                          disabled={savingInline}
                          className={`${inlineInputClass} font-semibold`}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label htmlFor="inline-contact-phone" className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                            Số điện thoại *
                          </label>
                          <input
                            id="inline-contact-phone"
                            type="tel"
                            maxLength={20}
                            value={inlineForm.contactPhone}
                            onChange={(e) => handleInlineFieldChange('contactPhone', e.target.value)}
                            disabled={savingInline}
                            className={`${inlineInputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="inline-contact-email" className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                            Email
                          </label>
                          <input
                            id="inline-contact-email"
                            type="email"
                            maxLength={255}
                            value={inlineForm.contactEmail}
                            onChange={(e) => handleInlineFieldChange('contactEmail', e.target.value)}
                            disabled={savingInline}
                            placeholder="khachhang@email.com"
                            className={inlineInputClass}
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="inline-delivery-address" className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                          Địa chỉ giao hàng
                        </label>
                        <input
                          id="inline-delivery-address"
                          type="text"
                          maxLength={255}
                          value={inlineForm.deliveryAddress}
                          onChange={(e) => handleInlineFieldChange('deliveryAddress', e.target.value)}
                          disabled={savingInline}
                          placeholder="Nhập địa chỉ giao hàng"
                          className={inlineInputClass}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-bold text-stone-900 text-sm">{detail.customerName}</p>
                      <p className="text-stone-600 flex items-center gap-2 font-mono">
                        <Phone className="h-3.5 w-3.5 text-stone-400" />
                        <span>{detail.customerPhone}</span>
                      </p>
                      {detail.customerEmail && (
                        <p className="text-stone-600 truncate">{detail.customerEmail}</p>
                      )}
                      <p className="text-stone-600 flex items-start gap-2">
                        <MapPin className="h-3.5 w-3.5 text-stone-400 mt-0.5 shrink-0" />
                        <span>{detail.deliveryAddress || 'Chưa cung cấp địa chỉ'}</span>
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-stone-200 p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-stone-600" /> Tiến độ & Phụ trách
                  </h3>
                  {isEditingInfo && inlineForm ? (
                    <div className="space-y-2 text-xs">
                      <div>
                        <label htmlFor="inline-req-title" className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                          Tiêu đề đặt đóng *
                        </label>
                        <input
                          id="inline-req-title"
                          type="text"
                          maxLength={200}
                          value={inlineForm.title}
                          onChange={(e) => handleInlineFieldChange('title', e.target.value)}
                          disabled={savingInline}
                          className={inlineInputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="inline-expected-date" className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                          Ngày mong muốn
                        </label>
                        <input
                          id="inline-expected-date"
                          type="date"
                          value={inlineForm.expectedDate}
                          onChange={(e) => handleInlineFieldChange('expectedDate', e.target.value)}
                          disabled={savingInline}
                          className={inlineInputClass}
                        />
                      </div>
                      {detail.assigneeName && (
                        <div className="flex justify-between pt-1">
                          <span className="text-stone-500">Sales phụ trách:</span>
                          <span className="font-medium text-stone-800">{detail.assigneeName}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Tiêu đề đặt đóng:</span>
                        <span className="font-medium text-stone-900">{detail.title}</span>
                      </div>
                      {detail.expectedDate && (
                        <div className="flex justify-between">
                          <span className="text-stone-500">Ngày mong muốn:</span>
                          <span className="font-medium text-stone-800">{formatDate(detail.expectedDate)}</span>
                        </div>
                      )}
                      {(detail.budgetMin || detail.budgetMax) && (
                        <div className="flex justify-between">
                          <span className="text-stone-500">Ngân sách dự kiến:</span>
                          <span className="font-mono text-stone-800">
                            {detail.budgetMin && detail.budgetMax
                              ? `${formatCurrency(detail.budgetMin)} – ${formatCurrency(detail.budgetMax)}`
                              : detail.budgetMin
                                ? `Từ ${formatCurrency(detail.budgetMin)}`
                                : `Đến ${formatCurrency(detail.budgetMax)}`}
                          </span>
                        </div>
                      )}
                      {detail.assigneeName && (
                        <div className="flex justify-between">
                          <span className="text-stone-500">Sales phụ trách:</span>
                          <span className="font-medium text-stone-800">{detail.assigneeName}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {detail.description && (
                <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs text-stone-700">
                  <span className="font-semibold text-stone-800 block mb-0.5">Yêu cầu từ khách hàng:</span>
                  <p className="whitespace-pre-line">{detail.description}</p>
                </div>
              )}

              {/* KHỐI TRỌNG TÂM: BẢN THIẾT KẾ CHO TỪNG SẢN PHẨM */}
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-4 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2 border-b border-stone-200 pb-2.5">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                      <FileUp className="h-4 w-4 text-stone-600" />
                      Hồ sơ bản vẽ kỹ thuật gửi bộ phận Sales
                    </h3>
                  </div>
                  <DesignStatusBadge count={totalOwnerDesignImages} />
                </div>

                {/* Danh sách từng món (chỉ điền ảnh + quy cách, gửi chung qua nút bên dưới) */}
                <div className="space-y-3.5">
                  {detail.items && detail.items.length > 0 ? (
                    detail.items.map((item, idx) => {
                      const itemKey = String(item.requestItemId || idx);
                      return (
                        <ItemDesignCard
                          key={itemKey}
                          item={item}
                          index={idx}
                          requestId={requestId}
                          generalImages={detail.images}
                          metadata={metadata}
                          draft={designDrafts[itemKey] || null}
                          readOnly={QUOTE_LOCKED_STATUSES.includes(detail.status)}
                          isPriceFinalized={isPriceFinalized}
                          isEditingInfo={isEditingInfo}
                          editDraft={inlineForm?.itemsByKey?.[itemKey] || null}
                          savingEdit={savingInline}
                          onEditDraftChange={(patch) => handleInlineItemChange(itemKey, patch)}
                          onDraftChange={(patch) => handleDraftChange(itemKey, patch)}
                          onUpdated={async (newData, opts = {}) => {
                            const isNormalizedDto =
                              Boolean(newData) &&
                              Array.isArray(newData.items) &&
                              Boolean(newData.requestCode || newData.requestId);
                            if (isNormalizedDto) {
                              setDetail(newData);
                              syncDesignDrafts(newData, { preserveDrafts: Boolean(opts.preserveDrafts) });
                            } else {
                              await refreshDetailSilently({ preserveDrafts: Boolean(opts.preserveDrafts) });
                            }
                            if (onUpdated) onUpdated();
                          }}
                        />
                      );
                    })
                  ) : (
                    <div className="rounded-lg bg-white p-4 text-center text-xs text-stone-500 border border-stone-200">
                      Yêu cầu này chưa có danh sách sản phẩm chi tiết.
                    </div>
                  )}
                </div>
              </div>

              {/* Khối chốt giá cuối cùng & nút gửi duy nhất sau khi làm việc với khách hàng */}
              <FinalQuoteSection
                detail={detail}
                requestId={requestId}
                designDrafts={designDrafts}
                onUpdated={async (newData, opts = {}) => {
                  const isNormalizedDto =
                    Boolean(newData) &&
                    Array.isArray(newData.items) &&
                    Boolean(newData.requestCode || newData.requestId);
                  if (isNormalizedDto) {
                    setDetail(newData);
                    syncDesignDrafts(newData, { preserveDrafts: Boolean(opts.preserveDrafts) });
                  } else {
                    await refreshDetailSilently({ preserveDrafts: Boolean(opts.preserveDrafts) });
                  }
                  if (onUpdated) onUpdated();
                }}
              />

              {/* Hợp đồng liên kết nếu đã tạo */}
              {detail.contract && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Đã tạo hợp đồng bán hàng</p>
                    <p className="mt-0.5 font-mono">
                      Mã HĐ: <strong className="font-bold">{detail.contract.contractCode}</strong> • Trạng thái: {detail.contract.status}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer modal */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-stone-200 bg-stone-50 px-6 py-3.5">
          <div>
            {canOwnerCancelRequest(detail) && onCancelRequest && (
              <button
                type="button"
                onClick={() => onCancelRequest(detail)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Hủy yêu cầu</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================
// ManageCustomerRequestsPage Component chính
// =========================================================
export function ManageCustomerRequestsPage() {
  // ── States bộ lọc ──
  const [search, setSearch] = useState('');
  const [searchBy, setSearchBy] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // ── Dữ liệu ──
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 10,
  });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // ── Detail modal & Cancel dialog ──
  const [viewingId, setViewingId] = useState(null);
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [cancellingRequest, setCancellingRequest] = useState(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  // ── Fetch (Cố định order_type: 'CUSTOM') ──
  const fetchRequests = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const params = {
        page,
        limit: pageSize,
        order_type: 'CUSTOM',
        ...(statusFilter !== 'ALL' && { status: statusFilter }),
      };

      if (search.trim()) {
        const keyword = search.trim();
        if (searchBy === 'REQUEST_CODE') {
          params.request_code = keyword;
        } else if (searchBy === 'CUSTOMER_NAME') {
          params.customer_name = keyword;
        } else if (searchBy === 'PHONE') {
          params.search = keyword;
          params.search_by = 'PHONE';
        } else {
          params.search = keyword;
          params.search_by = 'ALL';
        }
      }

      const res = await getRequests(params);
      const items = res.data || res.requests || [];
      setRequests(items);
      setPagination(
        res.pagination || {
          totalItems: res.totalItems || items.length,
          totalPages: res.totalPages || 1,
          currentPage: res.currentPage || 1,
          itemsPerPage: res.itemsPerPage || pageSize,
        }
      );
      if (isRefresh) toast.success('Đã làm mới dữ liệu');
    } catch (err) {
      const msg =
        err?.response?.data?.message || 'Không thể tải danh sách yêu cầu khách hàng.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, pageSize, statusFilter, search, searchBy]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleResetFilters = () => {
    setSearch('');
    setSearchBy('ALL');
    setStatusFilter('ALL');
    setPage(1);
  };

  const handleCancelConfirm = async (reason) => {
    if (!cancellingRequest || cancelLoading) return;
    setCancelLoading(true);
    try {
      const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
      await cancelRequest(
        cancellingRequest.requestId,
        trimmedReason ? { reason: trimmedReason } : {}
      );
      toast.success(`Đã hủy yêu cầu ${cancellingRequest.requestCode} thành công.`);
      const cancelledId = cancellingRequest.requestId;
      setCancellingRequest(null);
      if (viewingId === cancelledId) {
        setDetailRefreshKey((prev) => prev + 1);
      }
      fetchRequests(false);
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        'Không thể hủy yêu cầu khách hàng.';
      toast.error(msg);
    } finally {
      setCancelLoading(false);
    }
  };

  // Lọc chỉ hiển thị các yêu cầu thuộc trạng thái chủ xưởng quản lý
  const displayedRequests = useMemo(() => {
    return requests.filter((r) => OWNER_ALLOWED_STATUSES.includes(r.status));
  }, [requests]);

  // Thống kê nhanh theo các trạng thái dành riêng cho Chủ xưởng
  const stats = useMemo(() => {
    const designing = displayedRequests.filter((r) =>
      ['DESIGNING'].includes(r.status)
    ).length;
    const designed = displayedRequests.filter((r) =>
      ['DESIGNED', 'APPROVED'].includes(r.status)
    ).length;
    const confirmed = displayedRequests.filter((r) =>
      ['CONFIRMED'].includes(r.status)
    ).length;
    const draft = displayedRequests.filter((r) =>
      ['DRAFT', 'CONTRACT_CREATED'].includes(r.status)
    ).length;
    const converted = displayedRequests.filter((r) => r.status === 'CONVERTED').length;
    const rejected = displayedRequests.filter((r) => r.status === 'REJECTED').length;
    const cancelled = displayedRequests.filter((r) => r.status === 'CANCELLED').length;
    const total = pagination.totalItems || displayedRequests.length;
    return { total, designing, designed, confirmed, draft, converted, rejected, cancelled };
  }, [pagination.totalItems, displayedRequests]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (search.trim()) count++;
    if (statusFilter !== 'ALL') count++;
    if (searchBy !== 'ALL') count++;
    return count;
  }, [search, statusFilter, searchBy]);

  const searchPlaceholder = useMemo(() => {
    switch (searchBy) {
      case 'REQUEST_CODE':
        return 'Nhập mã yêu cầu cần tìm (ví dụ: REQ-20261124-0001)...';
      case 'CUSTOMER_NAME':
        return 'Nhập tên khách hàng cần tìm...';
      case 'PHONE':
        return 'Nhập số điện thoại khách hàng...';
      default:
        return 'Tìm theo mã yêu cầu, tên khách hàng, số điện thoại...';
    }
  }, [searchBy]);

  return (
    <div className="space-y-6 text-stone-900">
      {/* ── 1. TIÊU ĐỀ TRANG ─────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-stone-200 pb-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
            Quản lý yêu cầu khách hàng
          </h1>
          <p className="mt-1 text-xs text-stone-500 sm:text-sm">
            Xem và theo dõi các yêu cầu đặt đóng đồ gỗ của khách hàng, tải lên bản vẽ thiết kế kỹ thuật và chuyển tiếp thông tin cho bộ phận kinh doanh.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchRequests(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            title="Tải lại danh sách"
          >
            <RotateCw className={`h-3.5 w-3.5 text-stone-500 ${refreshing || loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 2. BỘ LỌC & TÌM KIẾM ─────────────────────────────── */}
      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-4">
        {/* Tabs trạng thái kèm số lượng (Các trạng thái thuộc phạm vi quản lý của Chủ xưởng) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 pb-3">
          {[
            { key: 'ALL', label: 'Tất cả yêu cầu', count: stats?.total ?? 0 },
            { key: 'DESIGNING', label: 'Chờ thiết kế', count: stats?.designing ?? 0 },
            { key: 'DESIGNED', label: 'Đã có bản vẽ', count: stats?.designed ?? 0 },
            { key: 'CONFIRMED', label: 'Đã chốt giá', count: stats?.confirmed ?? 0 },
            { key: 'DRAFT', label: 'Chờ ký hợp đồng', count: stats?.draft ?? 0 },
            { key: 'CONVERTED', label: 'Đã chuyển đơn hàng', count: stats?.converted ?? 0 },
            { key: 'REJECTED', label: 'Đã từ chối', count: stats?.rejected ?? 0 },
            { key: 'CANCELLED', label: 'Đã hủy', count: stats?.cancelled ?? 0 },
          ].map((tab) => {
            const isActive = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 ${isActive
                  ? 'bg-stone-900 text-white font-semibold'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900'
                  }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono font-medium ${isActive ? 'bg-stone-700 text-white' : 'bg-stone-200 text-stone-700'
                    }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Thanh tìm kiếm & bộ lọc */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Dropdown tiêu chí tìm kiếm */}
          <div className="w-full lg:w-44 shrink-0">
            <select
              aria-label="Tiêu chí tìm kiếm"
              value={searchBy}
              onChange={(e) => {
                setSearchBy(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-stone-300 bg-white py-2 px-3 text-xs text-stone-700 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
            >
              {SEARCH_BY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Ô nhập từ khóa tìm kiếm */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-stone-300 py-2 pl-9 pr-9 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 focus-visible:outline-none"
                title="Xóa từ khóa"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>Đặt lại ({activeFilterCount})</span>
            </button>
          )}
        </div>

        {/* Thông tin tóm tắt kết quả */}
        <div className="flex items-center justify-between border-t border-stone-100 pt-2.5 text-xs text-stone-500">
          <span>
            Hiển thị <strong className="font-semibold text-stone-800">{displayedRequests.length}</strong> trên tổng số{' '}
            <strong className="font-semibold text-stone-800">{pagination.totalItems}</strong> yêu cầu đặt đóng
            {search.trim() && (
              <span> với từ khóa &ldquo;<strong className="text-stone-900">{search.trim()}</strong>&rdquo;</span>
            )}
          </span>
          {pagination.totalPages > 1 && (
            <span>
              Trang {pagination.currentPage} / {pagination.totalPages}
            </span>
          )}
        </div>
      </section>

      {/* ── Thông báo lỗi (nếu có) ────────────────────────── */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ── 3. BẢNG DANH SÁCH YÊU CẦU ────────────────────────── */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
            <thead className="bg-stone-50 font-semibold text-stone-700">
              <tr>
                <th className="py-3 pl-4 pr-3 sm:pl-6 w-12 text-stone-500">STT</th>
                <th className="px-3 py-3">Mã yêu cầu</th>
                <th className="px-3 py-3">Khách hàng</th>
                <th className="px-3 py-3">Tiêu đề đặt đóng</th>
                <th className="px-3 py-3">Ngày gửi</th>
                <th className="px-3 py-3 text-center">Bản thiết kế</th>
                <th className="px-3 py-3 text-right">Giá chốt</th>
                <th className="px-3 py-3 text-center">Trạng thái</th>
                <th className="py-3 pl-3 pr-4 text-center sm:pr-6">Thao tác</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-stone-500">
                    <RotateCw className="mx-auto h-6 w-6 animate-spin text-stone-400 mb-2" />
                    <p className="text-xs">Đang tải danh sách yêu cầu...</p>
                  </td>
                </tr>
              ) : displayedRequests.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-stone-500">
                    <ClipboardList className="mx-auto h-10 w-10 text-stone-300 mb-2" />
                    <p className="text-sm font-semibold text-stone-800">Không tìm thấy yêu cầu đặt đóng nào</p>
                    <p className="mt-1 text-xs text-stone-500">
                      {search || statusFilter !== 'ALL'
                        ? 'Thử thay đổi từ khóa hoặc bộ lọc trạng thái.'
                        : 'Các yêu cầu gia công từ khách hàng sẽ xuất hiện tại đây.'}
                    </p>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Đặt lại bộ lọc</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                displayedRequests.map((req, idx) => {
                  const rowNum =
                    (pagination.currentPage - 1) * pagination.itemsPerPage + idx + 1;

                  return (
                    <tr
                      key={req.requestId}
                      className="hover:bg-stone-50 transition"
                    >
                      <td className="whitespace-nowrap py-3.5 pl-4 pr-3 sm:pl-6 text-stone-400 font-mono">
                        {rowNum}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 font-bold font-mono text-amber-900">
                        {req.requestCode}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-medium text-stone-900">
                            {req.customerName}
                          </span>
                          <span className="text-[11px] text-stone-500 font-mono flex items-center gap-1 mt-0.5">
                            <Phone className="h-3 w-3 text-stone-400" />
                            {req.customerPhone}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 max-w-[240px] truncate text-stone-800" title={req.title}>
                        {req.title}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-stone-600">
                        {formatDate(req.createdAt || req.createdate)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-center">
                        <DesignStatusBadge count={countOwnerDesignImages(req)} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right">
                        {Number(req.quotedPrice) > 0 ? (
                          <span className="font-mono font-semibold text-emerald-800">
                            {formatCurrency(req.quotedPrice)}
                          </span>
                        ) : (
                          <span className="text-stone-400">Chưa chốt</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-center">
                        <OrderRequestStatusBadge status={req.status} />
                      </td>
                      <td className="whitespace-nowrap py-3.5 pl-3 pr-4 text-center sm:pr-6">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingId(req.requestId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                            title={`Xem chi tiết & gửi bản vẽ ${req.requestCode}`}
                          >
                            <Eye className="h-3.5 w-3.5 text-stone-500" />
                            <span>Xem & Gửi thiết kế</span>
                          </button>
                          {canOwnerCancelRequest(req) && (
                            <button
                              type="button"
                              onClick={() => setCancellingRequest(req)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-600"
                              title={`Hủy yêu cầu ${req.requestCode}`}
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Hủy</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && displayedRequests.length > 0 && (
          <div className="p-3 border-t border-stone-200 bg-stone-50/50">
            <TablePagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              currentCount={displayedRequests.length}
              itemsPerPage={pagination.itemsPerPage}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageChange={(p) => setPage(p)}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
              itemLabel="yêu cầu"
              loading={loading}
            />
          </div>
        )}
      </div>

      {/* ── 4. MODAL CHI TIẾT ─────────────────────────────── */}
      {viewingId && (
        <RequestDetailModal
          requestId={viewingId}
          refreshKey={detailRefreshKey}
          disableEscape={Boolean(cancellingRequest)}
          onClose={() => setViewingId(null)}
          onUpdated={() => fetchRequests(false)}
          onCancelRequest={(reqDetail) => setCancellingRequest(reqDetail)}
        />
      )}

      {/* ── 5. HỘP THOẠI XÁC NHẬN HỦY YÊU CẦU ───────────────── */}
      <CancelRequestConfirmDialog
        request={cancellingRequest}
        loading={cancelLoading}
        onConfirm={handleCancelConfirm}
        onClose={() => {
          if (!cancelLoading) setCancellingRequest(null);
        }}
      />
    </div>
  );
}

export default ManageCustomerRequestsPage;
