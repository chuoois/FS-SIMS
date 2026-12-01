// =========================================================
// LeaderOrdersPage.jsx
// Màn hình Quản lý Sản xuất & Tiếp nhận đơn hàng dành cho Tổ trưởng xưởng (LEADERSTAFF)
//
// Chức năng:
// 1. Xem danh sách các đơn hàng được Owner phân công cho Tổ trưởng
// 2. Tiếp nhận đơn hàng sản xuất (chuyển sang IN_PRODUCTION)
// 3. Xem bản vẽ khóa, thông số kỹ thuật (Dài x Rộng x Cao cm), chất liệu, màu sắc
// 4. Gửi yêu cầu nghiệm thu lên Chủ xưởng (chuyển sang UNDER_INSPECTION)
// 5. Nhận lại đơn nếu Chủ xưởng nghiệm thu chưa đạt (khắc phục và nộp lại)
// =========================================================

import { Fragment, useState, useEffect, useCallback, useMemo } from 'react';
import {
  Package,
  Boxes,
  Search,
  RotateCw,
  Eye,
  CheckCircle2,
  Clock,
  Hammer,
  AlertTriangle,
  Truck,
  Send,
  Layers,
  X,
  FileCheck,
  AlertCircle,
  Palette,
  Ruler,
  Image as ImageIcon,
  Upload,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getLeaderOrders,
  leaderAcceptOrder,
  leaderSubmitInspection,
  uploadInspectionImages,
  getLeaderOrderDetail,
} from '../../services/leaderStaffService';
import { TablePagination } from '../../components/common/TablePagination';
import { formatVND, formatDateVN } from '../../utils/formatters';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900';

const STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả đơn' },
  { key: 'CONFIRMED', label: 'Chờ tiếp nhận' },
  { key: 'IN_PRODUCTION', label: 'Đang gia công' },
  { key: 'UNDER_INSPECTION', label: 'Chờ nghiệm thu' },
  { key: 'READY_TO_DELIVER', label: 'Nghiệm thu đạt' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
];

const getStatusBadge = (status, rejectReason) => {
  // Nếu IN_PRODUCTION có rejectReason => hiển thị đặc biệt
  if (status === 'IN_PRODUCTION' && rejectReason) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
        <AlertCircle className="h-3 w-3 shrink-0" />
        Làm lại (Nghiệm thu chưa đạt)
      </span>
    );
  }
  switch (status) {
    case 'CONFIRMED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          <Clock className="h-3 w-3 shrink-0" />
          Chờ tiếp nhận
        </span>
      );
    case 'IN_PRODUCTION':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
          <Hammer className="h-3 w-3 shrink-0" />
          Đang gia công
        </span>
      );
    case 'UNDER_INSPECTION':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
          <Clock className="h-3 w-3 shrink-0" />
          Chờ chủ nghiệm thu
        </span>
      );
    case 'READY_TO_DELIVER':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Nghiệm thu đạt (Chờ giao)
        </span>
      );
    case 'DELIVERING':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
          <Truck className="h-3 w-3 shrink-0" />
          Đang giao hàng
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Hoàn tất đơn
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
          {status}
        </span>
      );
  }
};

const getOrderItemKey = (item, idx) => String(item?.orderItemId ?? `idx-${idx}`);

const normalizeUrlArray = (list) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  list.forEach((entry) => {
    const raw = typeof entry === 'string' ? entry : (entry?.imageUrl || entry?.image_url || entry?.url || '');
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  });
  return out;
};

const extractInitialInspectionPhotos = (order) => {
  const items = order?.items || [];
  const itemMap = {};
  let hasAnyPerItem = false;

  items.forEach((it, idx) => {
    const urls = normalizeUrlArray(it?.inspectionImages);
    itemMap[getOrderItemKey(it, idx)] = urls;
    if (urls.length > 0) hasAnyPerItem = true;
  });

  const explicitGeneral = normalizeUrlArray(order?.generalInspectionImages);
  const allOrderInspections = normalizeUrlArray(order?.inspectionImages);
  const general =
    explicitGeneral.length > 0
      ? explicitGeneral
      : (!hasAnyPerItem ? allOrderInspections : []);

  return { itemMap, general };
};

function InspectionPhotoUploader({
  photos = [],
  uploading = false,
  onFileUpload,
  onRemovePhoto,
  emptyText = 'Chưa có ảnh thành phẩm nào được tải lên.',
}) {
  return (
    <div className="space-y-2.5">
      {photos.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {photos.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="relative group rounded-lg overflow-hidden border border-amber-200 aspect-video bg-white shadow-2xs"
            >
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="block h-full w-full"
                title="Xem ảnh kích thước đầy đủ"
              >
                <img
                  src={url}
                  alt={`Thành phẩm ${idx + 1}`}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
              </a>
              <button
                type="button"
                onClick={() => onRemovePhoto(idx)}
                className={`absolute top-1 right-1 rounded-full bg-rose-700 p-1 text-white shadow-xs opacity-90 hover:opacity-100 transition ${focusRing}`}
                title="Xóa ảnh này"
                aria-label="Xóa ảnh này"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-amber-200 bg-amber-50/40 p-3 text-center text-[11px] text-amber-800">
          {emptyText}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <label
          className={`inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-dashed border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-50 hover:border-amber-700 shadow-2xs ${focusRing}`}
        >
          <Upload className="h-3.5 w-3.5 text-amber-900" />
          <span>Chọn ảnh từ máy</span>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={onFileUpload}
            className="hidden"
          />
        </label>
        {uploading && (
          <span className="inline-flex items-center gap-1 text-amber-900 text-xs font-medium">
            <RotateCw className="h-3.5 w-3.5 animate-spin" /> Đang tải...
          </span>
        )}
      </div>
    </div>
  );
}

function OrderSetItemsList({ setItems = [], orderQty = 1, compact = false }) {
  if (!Array.isArray(setItems) || setItems.length === 0) return null;
  const totalPerSet = setItems.reduce((sum, si) => sum + (Number(si.quantity) || 1), 0);
  const qtyNum = Number(orderQty) || 1;

  return (
    <div className={`rounded-lg border border-amber-200/80 bg-amber-50/40 ${compact ? 'p-2.5' : 'p-3'} space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/60 pb-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-950">
          <Boxes className="h-3.5 w-3.5 text-amber-900 shrink-0" />
          <span>
            Thành phần trong bộ ({setItems.length} loại • {totalPerSet} món/bộ)
          </span>
        </span>
        {qtyNum > 1 && (
          <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-950">
            Đơn đặt {qtyNum} bộ • Tổng {totalPerSet * qtyNum} món cần gia công
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {setItems.map((si, sIdx) => {
          const dim =
            si.dimensions ||
            [si.lengthCm, si.widthCm, si.heightCm]
              .filter((v) => v !== null && v !== undefined && v !== '')
              .join(' × ');
          const matColor = [si.materialName, si.colorName].filter(Boolean).join(' • ');
          const unitQty = Number(si.quantity) || 1;
          const totalNeeded = unitQty * qtyNum;

          return (
            <div
              key={si.setItemId || si.productId || sIdx}
              className="flex items-start gap-2.5 rounded-lg border border-stone-200 bg-white p-2 text-[11px] shadow-2xs"
            >
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-stone-200 bg-stone-50 flex items-center justify-center">
                {si.imageUrl ? (
                  <a
                    href={si.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`block h-full w-full ${focusRing}`}
                    title="Xem ảnh món con"
                  >
                    <img
                      src={si.imageUrl}
                      alt={si.productName}
                      className="h-full w-full object-cover"
                    />
                  </a>
                ) : (
                  <Package className="h-4 w-4 text-stone-300" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-semibold text-stone-900 truncate">
                    #{sIdx + 1}. {si.productName}
                  </span>
                  <span className="shrink-0 rounded bg-stone-100 border border-stone-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-800">
                    {qtyNum > 1 ? `x${unitQty}/bộ (Tổng ${totalNeeded})` : `x${unitQty}`}
                  </span>
                </div>

                {si.productCode && (
                  <div className="font-mono text-[10px] text-stone-500">{si.productCode}</div>
                )}

                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-stone-600">
                  {dim && (
                    <span className="font-mono text-stone-800">
                      {String(dim).includes('cm') ? dim : `${dim} cm`}
                    </span>
                  )}
                  {matColor && (
                    <span className="inline-flex items-center gap-1">
                      {si.colorHex && (
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full border border-stone-300"
                          style={{ backgroundColor: si.colorHex }}
                        />
                      )}
                      <span>{matColor}</span>
                    </span>
                  )}
                </div>

                {si.description && !compact && (
                  <p className="mt-0.5 text-[10px] text-stone-500 line-clamp-2 italic">
                    {si.description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ItemInspectionCard({
  item,
  index,
  generalDesignImages = [],
  photos = [],
  uploading = false,
  onFileUpload,
  onRemovePhoto,
}) {
  const directDesignUrls = normalizeUrlArray([
    ...(Array.isArray(item.images) ? item.images : []),
    ...(item.imageUrl ? [item.imageUrl] : []),
  ]);
  const fallbackDesignUrls = normalizeUrlArray(generalDesignImages);
  const referenceUrls = directDesignUrls.length > 0 ? directDesignUrls : fallbackDesignUrls;
  const isUsingGeneralDesign = directDesignUrls.length === 0 && fallbackDesignUrls.length > 0;

  const dim = [item.lengthCm, item.widthCm, item.heightCm]
    .filter((v) => v !== null && v !== undefined && v !== '')
    .join(' × ');
  const matColor = [item.materialName, item.colorName].filter(Boolean).join(' • ');

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-3.5 transition hover:border-amber-300">
      {/* Header sản phẩm */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-stone-100">
        <div className="flex items-start gap-2.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-100 font-mono text-xs font-semibold text-stone-700">
            #{index + 1}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-xs text-stone-900">
                {item.productName || item.itemName || `Sản phẩm #${index + 1}`}
              </h4>
              {item.productCode && (
                <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
                  {item.productCode}
                </span>
              )}
              {(item.isSet || (Array.isArray(item.setItems) && item.setItems.length > 0)) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 border border-amber-200">
                  <Boxes className="h-3 w-3" />
                  Bộ {item.totalSetItems > 0 ? `${item.totalSetItems} món` : 'sản phẩm'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-stone-500 mt-0.5">
              <span>
                Kích thước:{' '}
                <strong className="font-mono text-stone-700">
                  {dim ? `${dim} cm` : 'Theo mẫu chuẩn'}
                </strong>
              </span>
              <span>•</span>
              <span>
                SL: <strong className="font-mono text-stone-800">{item.quantity || 1}</strong>
              </span>
              {matColor && (
                <>
                  <span>•</span>
                  <span className="text-stone-700">{matColor}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {photos.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              <span>Đã có {photos.length} ảnh thành phẩm</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600 border border-stone-200">
              <Clock className="h-3.5 w-3.5 text-stone-400" />
              <span>Chưa có ảnh thành phẩm</span>
            </span>
          )}
        </div>
      </div>

      {item.description && (
        <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-[11px] text-stone-700">
          <span className="font-semibold text-stone-800">Yêu cầu gia công: </span>
          <span>{item.description}</span>
        </div>
      )}

      {Array.isArray(item.setItems) && item.setItems.length > 0 && (
        <OrderSetItemsList setItems={item.setItems} orderQty={item.quantity} compact />
      )}

      {/* Khối đối chiếu 2 cột: Bản vẽ / Mẫu thiết kế vs Ảnh thành phẩm thực tế */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="rounded-lg border border-stone-200 bg-stone-50/50 p-3 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-1.5 border-b border-stone-200">
              <div className="flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-stone-600" />
                <h5 className="text-[11px] font-semibold text-stone-800 uppercase tracking-wide">
                  {isUsingGeneralDesign ? 'Bản vẽ chung của đơn' : 'Bản vẽ / Mẫu thiết kế'}
                </h5>
              </div>
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                {referenceUrls.length} ảnh
              </span>
            </div>

            {referenceUrls.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                {referenceUrls.map((url, rIdx) => (
                  <a
                    key={`${url}-${rIdx}`}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative rounded-lg overflow-hidden border border-stone-200 bg-white aspect-video hover:border-stone-400 transition"
                    title="Mở ảnh bản vẽ"
                  >
                    <img
                      src={url}
                      alt={`Bản vẽ ${rIdx + 1}`}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                    <span className="absolute bottom-1 right-1 rounded bg-stone-900/75 p-0.5 text-white opacity-0 group-hover:opacity-100 transition">
                      <ExternalLink className="h-2.5 w-2.5" />
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-stone-200 bg-white p-3 text-center text-[11px] text-stone-500 mt-2">
                Chưa có bản vẽ riêng cho sản phẩm này.
              </div>
            )}
          </div>
          <p className="text-[11px] text-stone-500 italic mt-1">
            Đối chiếu kỹ kích thước, màu sắc và đường nét trước khi chụp nghiệm thu.
          </p>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50/30 p-3 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-1.5 border-b border-amber-200 mb-2">
              <div className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-amber-800" />
                <h5 className="text-[11px] font-semibold text-amber-900 uppercase tracking-wide">
                  Ảnh thành phẩm thực tế
                </h5>
              </div>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                {photos.length} ảnh
              </span>
            </div>

            <InspectionPhotoUploader
              photos={photos}
              uploading={uploading}
              onFileUpload={onFileUpload}
              onRemovePhoto={onRemovePhoto}
              emptyText="Chưa có ảnh thành phẩm cho sản phẩm này. Hãy tải ảnh ở nút bên dưới."
            />
          </div>
          <p className="text-[11px] text-amber-800 italic mt-1">
            Ảnh sẽ gắn riêng vào sản phẩm này để Chủ xưởng đối chiếu từng món.
          </p>
        </div>
      </div>
    </div>
  );
}

export const LeaderOrdersPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 10,
  });

  // Modal chi tiết & thao tác
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Modal Gửi nghiệm thu (phân tách ảnh theo từng sản phẩm trong đơn)
  const [inspectionModalOpen, setInspectionModalOpen] = useState(false);
  const [inspectionNote, setInspectionNote] = useState('');
  const [itemInspectionImages, setItemInspectionImages] = useState({});
  const [generalInspectionImages, setGeneralInspectionImages] = useState([]);
  const [uploadingPhotoKey, setUploadingPhotoKey] = useState(null);
  const [searchBy, setSearchBy] = useState('ALL');
  const uploadingPhotos = Boolean(uploadingPhotoKey);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        page,
        limit,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
      };
      if (search.trim()) {
        const kw = search.trim();
        if (searchBy === 'ORDER_CODE') params.order_code = kw;
        else if (searchBy === 'CUSTOMER_NAME') params.customer_name = kw;
        else if (searchBy === 'PHONE') {
          params.search = kw;
          params.search_by = 'PHONE';
        } else {
          params.search = kw;
          params.search_by = 'ALL';
        }
      }
      const res = await getLeaderOrders(params);
      const list = Array.isArray(res?.data) ? res.data : (res?.orders ?? []);
      setOrders(list);

      if (res?.meta) {
        setPagination({
          totalItems: res.meta.total ?? list.length,
          totalPages: res.meta.totalPages ?? 1,
          currentPage: res.meta.page ?? page,
          itemsPerPage: res.meta.limit ?? limit,
        });
      } else if (res?.pagination) {
        setPagination(res.pagination);
      }
    } catch (err) {
      console.error('Lỗi khi tải đơn hàng của Tổ trưởng:', err);
      toast.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể tải danh sách đơn hàng được phân công.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, search, searchBy]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Phím tắt Esc đóng Modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (detailModalOpen) setDetailModalOpen(false);
        if (inspectionModalOpen) setInspectionModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [detailModalOpen, inspectionModalOpen]);

  // Thống kê nhanh 4 chỉ số KPI tổng quan
  const stats = useMemo(() => {
    const total = pagination.totalItems || orders.length;
    const confirmed = orders.filter((o) => o.status === 'CONFIRMED').length;
    const inProduction = orders.filter((o) => o.status === 'IN_PRODUCTION').length;
    const underInspection = orders.filter((o) => o.status === 'UNDER_INSPECTION').length;
    const readyToDeliver = orders.filter((o) => o.status === 'READY_TO_DELIVER').length;
    const completed = orders.filter((o) => o.status === 'COMPLETED').length;
    return {
      total,
      confirmed,
      inProduction,
      underInspection,
      readyToDeliver,
      completed,
    };
  }, [orders, pagination.totalItems]);

  const handleOpenDetail = async (order) => {
    try {
      setSelectedOrder(order);
      setDetailModalOpen(true);
      setLoadingDetail(true);
      const res = await getLeaderOrderDetail(order.orderId);
      const detail = res?.data ?? res?.order ?? null;
      if (detail) setSelectedOrder(detail);
    } catch (err) {
      console.error('Lỗi khi lấy chi tiết đơn:', err);
      toast.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể tải chi tiết đơn hàng.');
    } finally {
      setLoadingDetail(false);
    }
  };

  // 1. Tiếp nhận sản xuất
  const handleAcceptOrder = async (orderId) => {
    if (!window.confirm('Xác nhận tiếp nhận đơn hàng này vào dây chuyền sản xuất của xưởng?')) return;
    try {
      setActionLoading(true);
      const res = await leaderAcceptOrder(orderId);
      toast.success(res?.message || 'Đã tiếp nhận sản xuất! Đơn chuyển sang trạng thái Đang gia công.');
      fetchOrders();
      if (selectedOrder && selectedOrder.orderId === orderId) {
        const updatedOrder = res?.data ?? res?.order;
        setSelectedOrder((prev) => updatedOrder || { ...prev, status: 'IN_PRODUCTION' });
      }
    } catch (err) {
      console.error('Lỗi khi tiếp nhận đơn:', err);
      toast.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể tiếp nhận đơn hàng.');
    } finally {
      setActionLoading(false);
    }
  };

  // Xử lý upload ảnh nghiệm thu (cho từng sản phẩm hoặc ảnh chung khi đơn chưa có dòng sản phẩm)
  const handlePhotoFileUpload = async (targetKey, e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      setUploadingPhotoKey(targetKey);
      const uploadRes = await uploadInspectionImages(files);
      const urls = Array.isArray(uploadRes?.data)
        ? uploadRes.data
        : (uploadRes?.data?.urls || uploadRes?.data?.images || uploadRes?.urls || uploadRes?.images || []);
      if (urls.length === 0) {
        toast.error('Máy chủ không trả về đường dẫn ảnh. Vui lòng thử lại.');
        return;
      }
      if (targetKey === 'GENERAL') {
        setGeneralInspectionImages((prev) => [...prev, ...urls]);
      } else {
        setItemInspectionImages((prev) => ({
          ...prev,
          [targetKey]: [...(prev[targetKey] || []), ...urls],
        }));
      }
      toast.success(`Đã tải lên ${urls.length} ảnh thành phẩm.`);
    } catch (uploadErr) {
      console.error('Lỗi tải ảnh nghiệm thu:', uploadErr);
      toast.error(
        uploadErr?.response?.data?.detail ||
        uploadErr?.response?.data?.message ||
        'Không thể tải ảnh lên máy chủ (chỉ hỗ trợ JPG, PNG, WEBP tối đa 5MB).'
      );
    } finally {
      e.target.value = '';
      setUploadingPhotoKey(null);
    }
  };

  const handleRemovePhoto = (targetKey, index) => {
    if (targetKey === 'GENERAL') {
      setGeneralInspectionImages((prev) => prev.filter((_, idx) => idx !== index));
    } else {
      setItemInspectionImages((prev) => ({
        ...prev,
        [targetKey]: (prev[targetKey] || []).filter((_, idx) => idx !== index),
      }));
    }
  };

  // 3. Mở modal gửi nghiệm thu (nạp đầy đủ danh sách món + ảnh thiết kế đối chiếu)
  const handleOpenInspectionModal = async (order) => {
    const initial = extractInitialInspectionPhotos(order);
    setSelectedOrder(order);
    setInspectionNote('');
    setItemInspectionImages(initial.itemMap);
    setGeneralInspectionImages(initial.general);
    setInspectionModalOpen(true);

    try {
      const res = await getLeaderOrderDetail(order.orderId);
      const detail = res?.data ?? res?.order ?? null;
      if (detail && Number(detail.orderId) === Number(order.orderId)) {
        const refreshed = extractInitialInspectionPhotos(detail);
        setSelectedOrder(detail);
        setItemInspectionImages((prev) => {
          const next = { ...refreshed.itemMap };
          Object.keys(prev).forEach((k) => {
            if (prev[k]?.length > 0 && (!next[k] || next[k].length === 0)) {
              next[k] = prev[k];
            }
          });
          return next;
        });
        setGeneralInspectionImages((prev) => (prev.length > 0 ? prev : refreshed.general));
      }
    } catch {
      // Giữ dữ liệu hiện có từ danh sách nếu tải chi tiết nền thất bại
    }
  };

  // 3. Submit gửi yêu cầu nghiệm thu
  const handleSubmitInspection = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      setActionLoading(true);
      const orderItems = selectedOrder.items || [];
      const payloadImages = [];

      orderItems.forEach((it, idx) => {
        const key = getOrderItemKey(it, idx);
        const urls = itemInspectionImages[key] || [];
        urls.forEach((url) => {
          if (it.orderItemId) {
            payloadImages.push({ imageUrl: url, orderItemId: it.orderItemId });
          } else {
            payloadImages.push(url);
          }
        });
      });

      generalInspectionImages.forEach((url) => {
        payloadImages.push(url);
      });

      const res = await leaderSubmitInspection(selectedOrder.orderId, {
        note: inspectionNote.trim(),
        images: payloadImages,
      });
      toast.success('Đã gửi yêu cầu nghiệm thu kèm hình ảnh lên Chủ xưởng thành công!');
      setInspectionModalOpen(false);
      setInspectionNote('');
      setItemInspectionImages({});
      setGeneralInspectionImages([]);
      fetchOrders();
      if (selectedOrder) {
        const updatedOrder = res?.data ?? res?.order;
        setSelectedOrder((prev) => updatedOrder || { ...prev, status: 'UNDER_INSPECTION' });
      }
    } catch (err) {
      console.error('Lỗi khi gửi nghiệm thu:', err);
      toast.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể gửi yêu cầu nghiệm thu.');
    } finally {
      setActionLoading(false);
    }
  };

  // Đếm đơn bị reject cần xử lý
  const rejectedCount = orders.filter((o) => o.status === 'IN_PRODUCTION' && o.rejectReason).length;

  return (
    <div className="space-y-6">
      {/* ── 1. HEADER & HÀNH ĐỘNG CHÍNH ──────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-stone-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Hammer className="h-6 w-6 text-amber-900" />
            <h1 className="text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
              Quản Lý Sản Xuất Đơn Hàng
            </h1>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              Tổ Trưởng Xưởng
            </span>
          </div>
          <p className="mt-1 text-xs text-stone-500 sm:text-sm">
            Tiếp nhận đơn hàng được Chủ xưởng giao, bám sát bản vẽ kỹ thuật đã chốt, gia công và gửi nghiệm thu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchOrders}
            disabled={loading}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-50 active:scale-95 disabled:opacity-50 ${focusRing}`}
            title="Tải lại danh sách"
          >
            <RotateCw className={`h-3.5 w-3.5 text-stone-500 ${loading ? 'animate-spin text-amber-700' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 2. THỐNG KÊ TỔNG QUAN (4 CARDS) ───────────────────── */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Tổng số đơn */}
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs transition hover:border-stone-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Tổng đơn được giao</span>
            <div className="rounded-lg bg-stone-100 p-1.5 text-stone-700">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-bold font-mono text-stone-900 sm:text-2xl">
            {stats.total}
            <span className="ml-1.5 text-xs font-sans font-normal text-stone-400">đơn</span>
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Toàn bộ đơn hàng tổ trưởng phụ trách
          </div>
        </div>

        {/* Chờ tiếp nhận */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/30 p-4 shadow-xs transition hover:border-amber-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">Chờ tiếp nhận</span>
            <div className="rounded-lg bg-amber-100 p-1.5 text-amber-800">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-bold font-mono text-amber-900 sm:text-2xl">
            {stats.confirmed}
            <span className="ml-1.5 text-xs font-sans font-normal text-amber-700/70">đơn</span>
          </div>
          <div className="mt-1 text-[11px] text-amber-700/80">
            Chờ đưa vào dây chuyền sản xuất
          </div>
        </div>

        {/* Đang gia công */}
        <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-4 shadow-xs transition hover:border-amber-400">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-900">Đang gia công</span>
            <div className="rounded-lg bg-amber-200/60 p-1.5 text-amber-900">
              <Hammer className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-bold font-mono text-amber-950 sm:text-2xl">
            {stats.inProduction}
            <span className="ml-1.5 text-xs font-sans font-normal text-amber-800">trong xưởng</span>
          </div>
          <div className="mt-1 text-[11px] text-amber-800">
            {rejectedCount > 0 ? `${rejectedCount} đơn cần khắc phục làm lại` : 'Đang chế tác tại xưởng mộc'}
          </div>
        </div>

        {/* Hoàn thành / Nghiệm thu */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 shadow-xs transition hover:border-emerald-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">Thành phẩm hoàn tất</span>
            <div className="rounded-lg bg-emerald-100 p-1.5 text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-bold font-mono text-emerald-900 sm:text-2xl">
            {stats.completed}
            <span className="ml-1.5 text-xs font-sans font-normal text-emerald-700/70">thành phẩm</span>
          </div>
          <div className="mt-1 text-[11px] text-emerald-700/80">
            Đã nghiệm thu / hoàn tất
          </div>
        </div>
      </section>

      {/* ── Cảnh báo toàn trang nếu có đơn bị reject ── */}
      {rejectedCount > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 flex items-start gap-3 shadow-xs">
          <AlertTriangle className="h-5 w-5 text-rose-700 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold text-rose-900">
              {rejectedCount} đơn hàng nghiệm thu CHƯA ĐẠT — cần khắc phục và gửi lại
            </p>
            <p className="text-xs text-rose-700 mt-0.5">
              Chủ xưởng đã từ chối nghiệm thu. Vui lòng xem chi tiết lý do, khắc phục và gửi lại yêu cầu nghiệm thu.
            </p>
          </div>
        </div>
      )}

      {/* ── 3. TABS TRẠNG THÁI (PILL TABS CÓ COUNT) ───────────── */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-200 pb-3">
        {STATUS_TABS.map((tab) => {
          const isActive = statusFilter === tab.key;
          let count = stats.total;
          if (tab.key === 'CONFIRMED') count = stats.confirmed;
          if (tab.key === 'IN_PRODUCTION') count = stats.inProduction;
          if (tab.key === 'UNDER_INSPECTION') count = stats.underInspection;
          if (tab.key === 'READY_TO_DELIVER') count = stats.readyToDeliver;
          if (tab.key === 'COMPLETED') count = stats.completed;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition active:scale-95 ${focusRing} ${isActive
                ? 'bg-stone-900 text-white font-semibold shadow-xs'
                : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50 hover:text-stone-900'
                }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${isActive
                  ? 'bg-stone-800 text-stone-200'
                  : 'bg-stone-100 text-stone-600'
                  }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── 4. THANH TÌM KIẾM & BỘ LỌC ────────────────────────── */}
      <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1">
            <div className="w-full sm:w-48">
              <select
                aria-label="Tiêu chí tìm kiếm"
                value={searchBy}
                onChange={(e) => { setSearchBy(e.target.value); setPage(1); }}
                className={`w-full rounded-lg border border-stone-200 bg-stone-50 py-2 pl-3 pr-8 text-xs font-semibold text-stone-800 transition focus:border-stone-900 focus:bg-white focus:outline-none ${focusRing}`}
              >
                <option value="ALL">Tất cả tiêu chí</option>
                <option value="CUSTOMER_NAME">Tên khách hàng</option>
                <option value="ORDER_CODE">Mã đơn hàng</option>
                <option value="PHONE">Số điện thoại</option>
              </select>
            </div>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder={
                  searchBy === 'ORDER_CODE' ? 'Nhập mã đơn hàng (ví dụ: ORD-20261114-0001)...' :
                    searchBy === 'CUSTOMER_NAME' ? 'Nhập họ tên khách hàng...' :
                      searchBy === 'PHONE' ? 'Nhập số điện thoại khách...' :
                        'Tìm theo mã đơn hàng, tên khách, số điện thoại...'
                }
                className={`w-full rounded-lg border border-stone-200 py-2 pl-9 pr-8 text-xs text-stone-900 placeholder-stone-400 transition focus:border-stone-900 focus:outline-none ${focusRing}`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => { setSearch(''); setPage(1); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {(search || statusFilter !== 'ALL' || searchBy !== 'ALL') && (
            <button
              type="button"
              onClick={() => { setSearch(''); setSearchBy('ALL'); setStatusFilter('ALL'); setPage(1); }}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-rose-600 transition"
            >
              <X className="h-3.5 w-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Bảng danh sách đơn hàng ── */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 font-semibold text-stone-700">
              <tr>
                <th className="px-4 py-3">Mã đơn</th>
                <th className="px-4 py-3">Khách hàng</th>
                <th className="px-4 py-3">Hợp đồng</th>
                <th className="px-4 py-3">Loại đơn</th>
                <th className="px-4 py-3">Ngày giao mong muốn</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                <th className="px-4 py-3 text-center">Thao tác sản xuất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-stone-500">
                    <RotateCw className="mx-auto h-6 w-6 animate-spin text-amber-800" />
                    <p className="mt-2 text-xs">Đang tải danh sách đơn sản xuất...</p>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-stone-500">
                    <Package className="mx-auto h-10 w-10 text-stone-300" />
                    <p className="mt-2 text-sm font-semibold text-stone-800">Chưa có đơn hàng nào được phân công</p>
                    <p className="mt-1 text-xs text-stone-500">Khi Chủ xưởng duyệt và giao đơn, danh sách sẽ hiển thị tại đây.</p>
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr
                    key={o.orderId}
                    className={`hover:bg-stone-50/70 transition ${o.status === 'IN_PRODUCTION' && o.rejectReason ? 'bg-red-50/40' : ''}`}
                  >
                    <td className="px-4 py-3 font-mono font-bold text-amber-900">
                      {o.orderCode}
                      {o.status === 'IN_PRODUCTION' && o.rejectReason && (
                        <span className="ml-1.5 inline-flex items-center rounded bg-red-200 px-1 py-0.5 text-[10px] font-bold text-red-800">
                          Làm lại
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-stone-900">{o.contactName}</p>
                      <p className="text-[11px] text-stone-500">{o.contactPhone}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-stone-600">{o.contractCode || '---'}</td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                        {o.orderType === 'READY' ? 'Hàng sẵn' : 'May đo (CUSTOM)'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-stone-600 font-mono">
                      {o.expectedDate ? o.expectedDate.split('T')[0] : '---'}
                    </td>
                    <td className="px-4 py-3 text-center">{getStatusBadge(o.status, o.rejectReason)}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => handleOpenDetail(o)}
                          className={`inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 shadow-2xs transition hover:bg-stone-50 active:bg-stone-100 ${focusRing}`}
                        >
                          <Eye className="h-3 w-3 text-stone-500" />
                          Xem chi tiết
                        </button>

                        {/* Tiếp nhận */}
                        {o.status === 'CONFIRMED' && (
                          <button
                            onClick={() => handleAcceptOrder(o.orderId)}
                            disabled={actionLoading}
                            className={`inline-flex items-center gap-1 rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-amber-950 active:bg-amber-950 disabled:opacity-50 ${focusRing}`}
                          >
                            <Hammer className="h-3 w-3" />
                            Tiếp nhận
                          </button>
                        )}

                        {/* Gửi nghiệm thu khi IN_PRODUCTION */}
                        {o.status === 'IN_PRODUCTION' && (
                          <button
                            onClick={() => handleOpenInspectionModal(o)}
                            className={`inline-flex items-center gap-1 rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-amber-950 active:bg-amber-950 ${focusRing}`}
                          >
                            <Send className="h-3 w-3" />
                            {o.rejectReason ? 'Gửi lại' : 'Nghiệm thu'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pagination.currentPage || page}
          totalPages={pagination.totalPages || 1}
          totalItems={pagination.totalItems}
          currentCount={orders.length}
          itemsPerPage={limit}
          pageSizeOptions={[5, 10, 20, 50]}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
          itemLabel="đơn sản xuất"
          loading={loading}
        />
      </div>

      {/* ── MODAL CHI TIẾT ĐƠN HÀNG & THÔNG SỐ KỸ THUẬT ── */}
      {detailModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl my-8">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-100 p-2 text-amber-900">
                  <Hammer className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-stone-900 sm:text-lg">
                    Bản vẽ kỹ thuật & Thông số gia công #{selectedOrder.orderCode}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 mt-0.5">
                    <span>Khách hàng: <strong className="text-stone-700">{selectedOrder.contactName}</strong></span>
                    {selectedOrder.contractCode && <span>• Hợp đồng: <strong className="font-mono text-amber-900">{selectedOrder.contractCode}</strong></span>}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className={`rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition ${focusRing}`}
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="flex items-center justify-center py-16">
                <RotateCw className="h-6 w-6 animate-spin text-amber-900" />
              </div>
            ) : (
              <div className="overflow-y-auto p-6 text-xs text-stone-800 space-y-4">
                {/* Banner cảnh báo nghiệm thu thất bại */}
                {selectedOrder.rejectReason && selectedOrder.status === 'IN_PRODUCTION' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 flex items-start gap-2.5 shadow-2xs">
                    <AlertCircle className="h-5 w-5 shrink-0 text-rose-700 mt-0.5" />
                    <div>
                      <p className="font-bold text-rose-900">⚠️ Nghiệm thu KHÔNG ĐẠT — Cần khắc phục và gửi lại</p>
                      <p className="mt-1 text-rose-800">
                        <span className="font-semibold">Lý do từ Chủ xưởng:</span> {selectedOrder.rejectReason}
                      </p>
                      <p className="mt-1 text-rose-700">
                        Vui lòng khắc phục theo yêu cầu, sau đó nhấn "Gửi lại nghiệm thu" để nộp lại cho Chủ xưởng kiểm tra.
                      </p>
                    </div>
                  </div>
                )}

                {/* Banner bản vẽ đã khóa */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 flex items-center gap-2 text-amber-900 shadow-2xs">
                  <FileCheck className="h-5 w-5 shrink-0 text-amber-900" />
                  <span>
                    <strong>Bản vẽ đã khóa:</strong> Tổ trưởng và thợ xưởng gia công chính xác theo thông số kích thước và yêu cầu kỹ thuật bên dưới, không tự ý thay đổi.
                  </span>
                </div>

                {/* Thông tin đơn & giao hàng */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4">
                  <div>
                    <span className="text-stone-500">Khách hàng:</span>
                    <p className="font-semibold text-stone-900">{selectedOrder.contactName}</p>
                  </div>
                  <div>
                    <span className="text-stone-500">Số điện thoại:</span>
                    <p className="font-semibold text-stone-900">{selectedOrder.contactPhone}</p>
                  </div>
                  <div>
                    <span className="text-stone-500">Hợp đồng:</span>
                    <p className="font-mono font-semibold text-amber-900">{selectedOrder.contractCode || '---'}</p>
                  </div>
                  <div>
                    <span className="text-stone-500">Trạng thái:</span>
                    <div className="mt-0.5">{getStatusBadge(selectedOrder.status, selectedOrder.rejectReason)}</div>
                  </div>
                  <div>
                    <span className="text-stone-500">Ngày giao mong muốn:</span>
                    <p className="font-semibold text-stone-900">
                      {selectedOrder.expectedDate ? selectedOrder.expectedDate.split('T')[0] : '---'}
                    </p>
                  </div>
                  <div className="col-span-2 md:col-span-4">
                    <span className="text-stone-500">Địa chỉ giao hàng / lắp đặt:</span>
                    <p className="font-semibold text-stone-900">{selectedOrder.deliveryAddress || 'Nhận tại quầy'}</p>
                  </div>
                </div>

                {/* Yêu cầu thiết kế / mô tả nếu có */}
                {selectedOrder.requestTitle && (
                  <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
                    <p className="font-semibold text-stone-900">📐 Yêu cầu thiết kế: {selectedOrder.requestTitle}</p>
                    {selectedOrder.requestDescription && (
                      <p className="mt-1 text-stone-700">{selectedOrder.requestDescription}</p>
                    )}
                  </div>
                )}

                {/* Bảng sản phẩm kỹ thuật */}
                <div>
                  <h4 className="font-bold text-stone-900 mb-2 flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-amber-900" /> Chi tiết từng sản phẩm cần gia công
                  </h4>
                  <div className="rounded-xl border border-stone-200 overflow-hidden shadow-2xs">
                    <table className="w-full text-left">
                      <thead className="bg-stone-50 text-stone-700 font-semibold border-b border-stone-200">
                        <tr>
                          <th className="px-3 py-2">Sản phẩm</th>
                          <th className="px-3 py-2">
                            <span className="flex items-center gap-1"><Ruler className="h-3 w-3" /> Kích thước (D x R x C)</span>
                          </th>
                          <th className="px-3 py-2">
                            <span className="flex items-center gap-1"><Palette className="h-3 w-3" /> Chất liệu / Màu sắc</span>
                          </th>
                          <th className="px-3 py-2 text-center">SL</th>
                          <th className="px-3 py-2">Yêu cầu gia công</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {(selectedOrder.items || []).length === 0 ? (
                          <tr>
                            <td colSpan="5" className="px-3 py-4 text-center text-stone-400 italic">
                              Không có thông tin sản phẩm.
                            </td>
                          </tr>
                        ) : (
                          (selectedOrder.items || []).map((it, idx) => {
                            const dim = [it.lengthCm, it.widthCm, it.heightCm]
                              .filter((v) => v !== null && v !== undefined && v !== '')
                              .join(' × ');
                            const matColor = [it.materialName, it.colorName].filter(Boolean).join(' / ');
                            const hasSetItems = Array.isArray(it.setItems) && it.setItems.length > 0;
                            const isSetProduct = Boolean(it.isSet) || hasSetItems;
                            return (
                              <Fragment key={it.orderItemId || idx}>
                                <tr>
                                  <td className="px-3 py-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <p className="font-semibold text-stone-900">
                                        {it.productName || it.itemName}
                                      </p>
                                      {isSetProduct && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 border border-amber-200">
                                          <Boxes className="h-3 w-3" />
                                          Bộ {it.totalSetItems > 0 ? `${it.totalSetItems} món` : 'sản phẩm'}
                                        </span>
                                      )}
                                    </div>
                                    {it.productCode && (
                                      <span className="text-[10px] font-mono text-stone-500">({it.productCode})</span>
                                    )}
                                    {it.categoryName && (
                                      <span className="ml-1 rounded bg-stone-100 px-1 py-0.5 text-[10px] text-stone-600">{it.categoryName}</span>
                                    )}
                                    {it.roomName && (
                                      <span className="ml-1 rounded bg-stone-100 px-1 py-0.5 text-[10px] text-stone-700">{it.roomName}</span>
                                    )}
                                    {/* Ảnh thiết kế / bản vẽ */}
                                    {it.images && it.images.length > 0 && (
                                      <div className="mt-1.5 flex gap-1 flex-wrap">
                                        {it.images.map((img, iIdx) => (
                                          <a key={iIdx} href={img.imageUrl} target="_blank" rel="noopener noreferrer">
                                            <img
                                              src={img.imageUrl}
                                              alt={`Bản vẽ ${iIdx + 1}`}
                                              className="h-10 w-10 rounded border border-stone-200 object-cover hover:scale-105 transition"
                                            />
                                          </a>
                                        ))}
                                      </div>
                                    )}
                                    {it.imageUrl && (!it.images || it.images.length === 0) && (
                                      <div className="mt-1.5">
                                        <a href={it.imageUrl} target="_blank" rel="noopener noreferrer">
                                          <img
                                            src={it.imageUrl}
                                            alt="Hình sản phẩm"
                                            className="h-10 w-10 rounded border border-stone-200 object-cover hover:scale-105 transition"
                                          />
                                        </a>
                                      </div>
                                    )}
                                    {/* Ảnh thành phẩm đã gửi nghiệm thu cho riêng sản phẩm này */}
                                    {Array.isArray(it.inspectionImages) && it.inspectionImages.length > 0 && (
                                      <div className="mt-2">
                                        <span className="block text-[10px] font-semibold text-amber-900 mb-1">
                                          Thành phẩm đã gửi ({it.inspectionImages.length}):
                                        </span>
                                        <div className="flex gap-1 flex-wrap">
                                          {it.inspectionImages.map((imgUrl, pIdx) => (
                                            <a key={pIdx} href={imgUrl} target="_blank" rel="noopener noreferrer">
                                              <img
                                                src={imgUrl}
                                                alt={`Thành phẩm ${pIdx + 1}`}
                                                className="h-10 w-10 rounded border border-amber-300 object-cover hover:scale-105 transition"
                                              />
                                            </a>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-stone-900 font-bold">
                                    {dim ? `${dim} cm` : <span className="text-stone-400 font-normal italic">Theo mẫu chuẩn</span>}
                                  </td>
                                  <td className="px-3 py-2">
                                    {matColor ? (
                                      <div>
                                        {it.materialName && (
                                          <span className="block font-semibold text-stone-800">{it.materialName}</span>
                                        )}
                                        {it.colorName && (
                                          <span className="inline-flex items-center gap-1">
                                            {it.colorHex && (
                                              <span
                                                className="inline-block h-3 w-3 rounded-full border border-stone-300"
                                                style={{ backgroundColor: it.colorHex }}
                                              />
                                            )}
                                            <span className="text-stone-700">{it.colorName}</span>
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-stone-400 italic">Theo quy chuẩn</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-center font-bold text-amber-900">{it.quantity}</td>
                                  <td className="px-3 py-2 text-stone-600 italic">
                                    {it.description || <span className="text-stone-400">Theo quy chuẩn xưởng</span>}
                                  </td>
                                </tr>
                                {hasSetItems && (
                                  <tr className="bg-stone-50/70">
                                    <td colSpan="5" className="px-3 pb-3 pt-1">
                                      <OrderSetItemsList setItems={it.setItems} orderQty={it.quantity} />
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Ảnh nghiệm thu trước đó (nếu có) */}
                {selectedOrder.inspectionImages && selectedOrder.inspectionImages.length > 0 && (
                  <div>
                    <h4 className="font-bold text-stone-900 mb-2">📸 Ảnh đã gửi nghiệm thu lần trước:</h4>
                    <div className="grid grid-cols-4 gap-2">
                      {selectedOrder.inspectionImages.map((img, idx) => (
                        <a key={idx} href={img} target="_blank" rel="noopener noreferrer">
                          <img
                            src={img}
                            alt={`Ảnh nghiệm thu ${idx + 1}`}
                            className="rounded-lg border border-stone-200 object-cover aspect-video w-full hover:opacity-90 transition"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Footer Modal */}
            <div className="flex items-center justify-between border-t border-stone-200 bg-stone-50/80 px-6 py-4">
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className={`rounded-lg border border-stone-200 bg-white px-4 py-2 font-semibold text-stone-700 shadow-2xs transition hover:bg-stone-50 active:bg-stone-100 ${focusRing}`}
              >
                Đóng
              </button>

              <div className="flex items-center gap-2">
                {selectedOrder.status === 'CONFIRMED' && (
                  <button
                    type="button"
                    onClick={() => handleAcceptOrder(selectedOrder.orderId)}
                    disabled={actionLoading}
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-5 py-2 font-bold text-white shadow-2xs transition hover:bg-amber-950 active:bg-amber-950 disabled:opacity-50 ${focusRing}`}
                  >
                    <Hammer className="h-4 w-4" />
                    Tiếp nhận sản xuất
                  </button>
                )}

                {selectedOrder.status === 'IN_PRODUCTION' && (
                  <button
                    type="button"
                    onClick={() => { setDetailModalOpen(false); handleOpenInspectionModal(selectedOrder); }}
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-5 py-2 font-bold text-white shadow-2xs transition hover:bg-amber-950 active:bg-amber-950 ${focusRing}`}
                  >
                    <Send className="h-4 w-4" />
                    {selectedOrder.rejectReason ? 'Gửi lại nghiệm thu' : 'Gửi Chủ xưởng nghiệm thu'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL GỬI NGHIỆM THU KÈM HÌNH ẢNH THÀNH PHẨM THEO TỪNG SẢN PHẨM ── */}
      {inspectionModalOpen && selectedOrder && (() => {
        const orderItems = selectedOrder.items || [];
        const itemsWithPhotosCount = orderItems.filter(
          (it, idx) => (itemInspectionImages[getOrderItemKey(it, idx)] || []).length > 0
        ).length;
        const totalPhotoCount =
          orderItems.reduce(
            (sum, it, idx) => sum + (itemInspectionImages[getOrderItemKey(it, idx)] || []).length,
            0
          ) + generalInspectionImages.length;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs overflow-y-auto">
            <div className="w-full max-w-3xl rounded-2xl border border-stone-200 bg-white shadow-2xl my-6 overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-stone-50">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-amber-100 p-2 text-amber-900">
                    <Send className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-stone-900">
                      {selectedOrder.rejectReason ? 'Gửi lại nghiệm thu' : 'Nộp nghiệm thu sản phẩm'}{' '}
                      <span className="font-mono text-amber-900">#{selectedOrder.orderCode}</span>
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Cập nhật ảnh thành phẩm thực tế cho từng sản phẩm để Chủ xưởng đối chiếu bản vẽ và thẩm định
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectionModalOpen(false)}
                  className={`rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition ${focusRing}`}
                  aria-label="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitInspection} className="text-xs">
                <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto bg-stone-50/40">
                  {/* Banner lý do reject nếu có */}
                  {selectedOrder.rejectReason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 flex items-start gap-2.5 text-xs shadow-2xs">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" />
                      <div>
                        <p className="font-bold text-rose-900">Lý do nghiệm thu KHÔNG ĐẠT lần trước:</p>
                        <p className="text-rose-800 mt-0.5">{selectedOrder.rejectReason}</p>
                        <p className="text-rose-700 mt-1 italic">
                          Vui lòng khắc phục và cập nhật ảnh thành phẩm + ghi chú cải thiện bên dưới.
                        </p>
                      </div>
                    </div>
                  )}

                  {orderItems.length > 0 ? (
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-amber-900" />
                          <span>Ảnh thành phẩm theo từng sản phẩm ({orderItems.length} món)</span>
                        </h4>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${itemsWithPhotosCount === orderItems.length
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                        >
                          <span className="font-mono">
                            {itemsWithPhotosCount}/{orderItems.length}
                          </span>{' '}
                          sản phẩm đã có ảnh ({totalPhotoCount} ảnh)
                        </span>
                      </div>

                      {orderItems.map((it, idx) => {
                        const itemKey = getOrderItemKey(it, idx);
                        return (
                          <ItemInspectionCard
                            key={itemKey}
                            item={it}
                            index={idx}
                            generalDesignImages={selectedOrder.images}
                            photos={itemInspectionImages[itemKey] || []}
                            uploading={uploadingPhotoKey === itemKey}
                            onFileUpload={(e) => handlePhotoFileUpload(itemKey, e)}
                            onRemovePhoto={(pIdx) => handleRemovePhoto(itemKey, pIdx)}
                          />
                        );
                      })}

                      {generalInspectionImages.length > 0 && (
                        <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-stone-800">
                              Ảnh nghiệm thu chung toàn đơn ({generalInspectionImages.length})
                            </span>
                          </div>
                          <InspectionPhotoUploader
                            photos={generalInspectionImages}
                            uploading={uploadingPhotoKey === 'GENERAL'}
                            onFileUpload={(e) => handlePhotoFileUpload('GENERAL', e)}
                            onRemovePhoto={(pIdx) => handleRemovePhoto('GENERAL', pIdx)}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5">
                      <label className="block font-semibold text-stone-700">
                        Ảnh thành phẩm thực tế để Chủ xưởng thẩm định:
                      </label>
                      <InspectionPhotoUploader
                        photos={generalInspectionImages}
                        uploading={uploadingPhotoKey === 'GENERAL'}
                        onFileUpload={(e) => handlePhotoFileUpload('GENERAL', e)}
                        onRemovePhoto={(pIdx) => handleRemovePhoto('GENERAL', pIdx)}
                        emptyText="Chưa có ảnh nào được đính kèm. Khuyến khích chụp 1-3 góc để Chủ xưởng thẩm định nhanh chóng."
                      />
                    </div>
                  )}

                  {/* Ghi chú hoàn thiện */}
                  <div className="rounded-xl border border-stone-200 bg-white p-4">
                    <label
                      htmlFor="inspection-submit-note"
                      className="block font-semibold text-stone-700 mb-1.5"
                    >
                      {selectedOrder.rejectReason
                        ? 'Mô tả cải thiện / Kết quả khắc phục:'
                        : 'Ghi chú hoàn thiện / Kết quả tự kiểm tra tại xưởng:'}
                    </label>
                    <textarea
                      id="inspection-submit-note"
                      rows="3"
                      value={inspectionNote}
                      onChange={(e) => setInspectionNote(e.target.value)}
                      placeholder={
                        selectedOrder.rejectReason
                          ? 'VD: Đã sửa lại mối ghép theo yêu cầu, kiểm tra lại toàn bộ phụ kiện.'
                          : 'VD: Đã hoàn thiện sơn PU 3 lớp, các mối ghép khít, phụ kiện Hafele lắp chuẩn, tải trọng đạt yêu cầu.'
                      }
                      className={`w-full rounded-lg border border-stone-200 p-2.5 text-xs text-stone-900 placeholder-stone-400 transition focus:border-amber-800 focus:outline-none focus:ring-1 focus:ring-amber-800 ${focusRing}`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-6 py-3.5">
                  <span className="text-[11px] text-stone-500">
                    Tổng số ảnh đính kèm: <strong className="font-mono text-stone-800">{totalPhotoCount}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectionModalOpen(false)}
                      className={`rounded-lg border border-stone-200 bg-white px-4 py-2 font-semibold text-stone-700 shadow-2xs transition hover:bg-stone-50 active:bg-stone-100 ${focusRing}`}
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={actionLoading || uploadingPhotos}
                      className={`rounded-lg bg-amber-900 px-5 py-2 font-bold text-white shadow-2xs transition hover:bg-amber-950 active:bg-amber-950 disabled:opacity-50 ${focusRing}`}
                    >
                      {actionLoading
                        ? 'Đang gửi...'
                        : selectedOrder.rejectReason
                          ? 'Xác nhận gửi lại nghiệm thu'
                          : 'Xác nhận nộp nghiệm thu'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default LeaderOrdersPage;
