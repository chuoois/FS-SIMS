// =========================================================
// ManageCategoriesPage.jsx
// Giao diện Quản lý Danh mục Sản phẩm dành riêng cho Chủ xưởng (Owner)
// Chức năng:
//  - Xem danh sách danh mục nội thất (tìm kiếm mã, tên, mô tả; lọc theo tình trạng có sản phẩm; phân trang)
//  - Thống kê KPI: Tổng danh mục, Có sản phẩm, Chưa có sản phẩm, Tổng sản phẩm liên kết
//  - Tạo mới danh mục (mã tự sinh CAT-xxx, tên bắt buộc, kiểm tra trùng 409)
//  - Chỉnh sửa danh mục (tên, mô tả; khoá mã để bảo toàn tham chiếu)
//  - Xem chi tiết danh mục & toàn bộ danh sách sản phẩm liên kết (giá, tồn kho, trạng thái)
//  - Xóa danh mục an toàn: Chỉ cho phép xóa khi danh mục không có sản phẩm nào; nếu có sản phẩm, hiển thị cảnh báo và chặn xóa (409 conflict)
// Chuẩn hóa 100% theo FSSIMS Design System (Xưởng sản xuất đồ gỗ nội thất Góc Nhà)
// =========================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FolderTree,
  Plus,
  Search,
  RotateCw,
  Eye,
  Pencil,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X,
  Package,
  Layers,
  Boxes,
  PackageCheck,
  ChevronRight,
  Info,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getCategories,
  getCategorySummary,
  getNextCategoryCode,
  getCategoryDetail,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../../services/categoryService';
import { TablePagination } from '../../components/common/TablePagination';
import { formatVND, formatDateVN } from '../../utils/formatters';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900';

const FILTER_TABS = [
  { key: 'ALL', label: 'Tất cả danh mục' },
  { key: 'HAS_PRODUCTS', label: 'Có sản phẩm' },
  { key: 'EMPTY', label: 'Chưa có sản phẩm' },
];

export const ManageCategoriesPage = () => {
  // ── States ───────────────────────────────────────────────
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Summary KPI
  const [summary, setSummary] = useState({
    totalCategories: 0,
    categoriesWithProducts: 0,
    emptyCategories: 0,
    totalProductsLinked: 0,
  });

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTab, setSelectedTab] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pagination, setPagination] = useState({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 10,
  });

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Selected category & detail data
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Forms state
  const [createForm, setCreateForm] = useState({
    category_code: '',
    category_name: '',
    description: '',
  });
  const [editForm, setEditForm] = useState({
    category_name: '',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // Delete conflict state (409)
  const [deleteConflict, setDeleteConflict] = useState(null);

  // ── Fetch danh sách danh mục & thống kê ──────────────────
  const fetchSummary = useCallback(async () => {
    try {
      const res = await getCategorySummary();
      if (res?.data) {
        setSummary(res.data);
      }
    } catch {
      // Bỏ qua lỗi thống kê nhẹ nhàng
    }
  }, []);

  const fetchCategories = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        let hasProductsParam;
        if (selectedTab === 'HAS_PRODUCTS') hasProductsParam = true;
        if (selectedTab === 'EMPTY') hasProductsParam = false;

        const params = {
          search: searchTerm.trim() || undefined,
          hasProducts: hasProductsParam,
          page: currentPage,
          limit: pageSize,
        };

        const res = await getCategories(params);
        const list = Array.isArray(res?.data) ? res.data : [];
        setCategories(list);

        if (res?.meta) {
          setPagination({
            totalItems: res.meta.total,
            totalPages: res.meta.totalPages,
            currentPage: res.meta.page,
            itemsPerPage: res.meta.limit,
          });
        } else {
          setPagination({
            totalItems: list.length,
            totalPages: 1,
            currentPage: 1,
            itemsPerPage: pageSize,
          });
        }
      } catch (err) {
        const errorDetail = err?.response?.data?.detail || 'Không thể tải danh sách danh mục sản phẩm';
        toast.error(errorDetail);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [searchTerm, selectedTab, currentPage, pageSize]
  );

  useEffect(() => {
    fetchCategories();
    fetchSummary();
  }, [fetchCategories, fetchSummary]);

  // ── Handlers mở modal tạo mới ────────────────────────────
  const handleOpenCreateModal = async () => {
    try {
      const res = await getNextCategoryCode();
      const nextCode = res?.data?.next_code || 'CAT-001';
      setCreateForm({
        category_code: nextCode,
        category_name: '',
        description: '',
      });
    } catch {
      setCreateForm({
        category_code: 'CAT-001',
        category_name: '',
        description: '',
      });
    }
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.category_code.trim()) {
      toast.error('Vui lòng nhập mã danh mục');
      return;
    }
    if (!createForm.category_name.trim()) {
      toast.error('Vui lòng nhập tên danh mục');
      return;
    }

    try {
      setSubmitting(true);
      await createCategory({
        category_code: createForm.category_code.trim(),
        category_name: createForm.category_name.trim(),
        description: createForm.description.trim() || null,
      });
      toast.success('Tạo danh mục sản phẩm thành công');
      setIsCreateOpen(false);
      fetchCategories();
      fetchSummary();
    } catch (err) {
      const errorDetail = err?.response?.data?.detail || 'Không thể tạo mới danh mục';
      toast.error(errorDetail);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handlers mở modal chỉnh sửa ──────────────────────────
  const handleOpenEditModal = (cat) => {
    setSelectedCategory(cat);
    setEditForm({
      category_name: cat.category_name || '',
      description: cat.description || '',
    });
    setIsEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editForm.category_name.trim()) {
      toast.error('Vui lòng nhập tên danh mục');
      return;
    }

    try {
      setSubmitting(true);
      await updateCategory(selectedCategory.category_id, {
        category_name: editForm.category_name.trim(),
        description: editForm.description.trim() || null,
      });
      toast.success('Cập nhật danh mục sản phẩm thành công');
      setIsEditOpen(false);
      fetchCategories();
      fetchSummary();
    } catch (err) {
      const errorDetail = err?.response?.data?.detail || 'Không thể cập nhật danh mục';
      toast.error(errorDetail);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handlers xem chi tiết ────────────────────────────────
  const handleOpenDetailModal = async (cat) => {
    setSelectedCategory(cat);
    setIsDetailOpen(true);
    setLoadingDetail(true);
    try {
      const res = await getCategoryDetail(cat.category_id);
      setDetailData(res?.data || null);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Không thể tải chi tiết danh mục');
      setDetailData(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  // ── Handlers xóa danh mục ────────────────────────────────
  const handleOpenDeleteModal = (cat) => {
    setSelectedCategory(cat);
    setDeleteConflict(null);
    setIsDeleteOpen(true);
  };

  const handleDeleteSubmit = async () => {
    if (!selectedCategory) return;
    try {
      setSubmitting(true);
      await deleteCategory(selectedCategory.category_id);
      toast.success(`Đã xóa danh mục "${selectedCategory.category_name}"`);
      setIsDeleteOpen(false);
      fetchCategories();
      fetchSummary();
    } catch (err) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail || 'Không thể xóa danh mục';
      if (status === 409) {
        setDeleteConflict({
          message: detail,
          productCount: err?.response?.data?.productCount || selectedCategory.product_count || 1,
        });
      } else {
        toast.error(detail);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Tiêu đề trang & Nút hành động chính ──────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">
            <FolderTree className="h-3.5 w-3.5 text-stone-700" aria-hidden="true" />
            <span>Góc Nhà • Quản lý danh mục</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Quản lý danh mục sản phẩm
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Phân loại danh mục nội thất gỗ (Bàn, Ghế, Tủ, Giường...), theo dõi sản phẩm liên kết và quản lý toàn vẹn dữ liệu.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              fetchCategories(true);
              fetchSummary();
            }}
            disabled={loading || refreshing}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 shadow-xs hover:bg-stone-50 hover:text-stone-900 disabled:opacity-50 ${focusRing}`}
            title="Làm mới danh sách"
          >
            <RotateCw
              className={`h-3.5 w-3.5 text-stone-500 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className={`inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-950 ${focusRing}`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm danh mục</span>
          </button>
        </div>
      </div>

      {/* ── Thống kê KPI Cards ───────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Tổng danh mục</span>
            <span className="rounded-lg bg-stone-100 p-2 text-stone-700">
              <FolderTree className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-stone-900">{summary.totalCategories}</p>
          <p className="mt-1 text-xs text-stone-500">Loại nội thất đang quản lý</p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Có sản phẩm</span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{summary.categoriesWithProducts}</p>
          <p className="mt-1 text-xs text-stone-500">Danh mục đang lưu thông</p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Chưa có món</span>
            <span className="rounded-lg bg-amber-50 p-2 text-amber-800">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-800">{summary.emptyCategories}</p>
          <p className="mt-1 text-xs text-stone-500">Chưa gắn sản phẩm nào</p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Sản phẩm liên kết</span>
            <span className="rounded-lg bg-stone-100 p-2 text-stone-700">
              <Boxes className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-stone-900">{summary.totalProductsLinked}</p>
          <p className="mt-1 text-xs text-stone-500">Tổng sản phẩm toàn danh mục</p>
        </div>
      </div>

      {/* ── Thanh công cụ tìm kiếm và bộ lọc ─────────────────── */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Ô tìm kiếm */}
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm theo mã, tên danh mục, mô tả..."
              className={`w-full rounded-lg border border-stone-200 bg-white py-2 pl-9 pr-9 text-xs text-stone-900 placeholder:text-stone-400 ${focusRing}`}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Phân trang: số dòng mỗi trang */}
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <label htmlFor="pageSizeSelect" className="text-xs text-stone-500">
              Hiển thị:
            </label>
            <select
              id="pageSizeSelect"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className={`rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 ${focusRing}`}
            >
              <option value={5}>5 mục</option>
              <option value={10}>10 mục</option>
              <option value={20}>20 mục</option>
              <option value={50}>50 mục</option>
            </select>
          </div>
        </div>

        {/* Tab lọc trạng thái */}
        <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          {FILTER_TABS.map((tab) => {
            const isActive = selectedTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setSelectedTab(tab.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${focusRing} ${
                  isActive
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Bảng danh sách danh mục ─────────────────────────── */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-stone-700">
            <thead className="border-b border-stone-200 bg-stone-50/80 font-semibold uppercase tracking-wider text-stone-600">
              <tr>
                <th scope="col" className="px-4 py-3">Mã danh mục</th>
                <th scope="col" className="px-4 py-3">Tên danh mục</th>
                <th scope="col" className="px-4 py-3">Mô tả</th>
                <th scope="col" className="px-4 py-3 text-center">Sản phẩm liên kết</th>
                <th scope="col" className="px-4 py-3">Ngày tạo</th>
                <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-4 py-3.5"><div className="h-4 w-16 rounded bg-stone-200" /></td>
                    <td className="px-4 py-3.5"><div className="h-4 w-28 rounded bg-stone-200" /></td>
                    <td className="px-4 py-3.5"><div className="h-4 w-48 rounded bg-stone-200" /></td>
                    <td className="px-4 py-3.5 text-center"><div className="mx-auto h-4 w-12 rounded bg-stone-200" /></td>
                    <td className="px-4 py-3.5"><div className="h-4 w-20 rounded bg-stone-200" /></td>
                    <td className="px-4 py-3.5 text-right"><div className="ml-auto h-4 w-20 rounded bg-stone-200" /></td>
                  </tr>
                ))
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <div className="rounded-full bg-stone-100 p-3 text-stone-400">
                        <FolderTree className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-stone-800">
                        Không tìm thấy danh mục nào
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        {searchTerm
                          ? `Không có danh mục nào khớp với từ khóa "${searchTerm}". Vui lòng thử từ khóa khác.`
                          : 'Hiện chưa có danh mục sản phẩm nào trong hệ thống.'}
                      </p>
                      {searchTerm ? (
                        <button
                          type="button"
                          onClick={() => setSearchTerm('')}
                          className={`mt-4 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 ${focusRing}`}
                        >
                          Xóa tìm kiếm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleOpenCreateModal}
                          className={`mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-950 ${focusRing}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Thêm danh mục đầu tiên</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.category_id} className="transition-colors hover:bg-stone-50/70">
                    {/* Mã danh mục */}
                    <td className="px-4 py-3 font-mono font-medium text-stone-900">
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-800">
                        {cat.category_code}
                      </span>
                    </td>

                    {/* Tên danh mục */}
                    <td className="px-4 py-3 font-medium text-stone-900">
                      <button
                        type="button"
                        onClick={() => handleOpenDetailModal(cat)}
                        className={`text-left hover:text-amber-900 hover:underline ${focusRing}`}
                      >
                        {cat.category_name}
                      </button>
                    </td>

                    {/* Mô tả */}
                    <td className="px-4 py-3 text-stone-600 max-w-xs truncate" title={cat.description || ''}>
                      {cat.description || '—'}
                    </td>

                    {/* Số sản phẩm */}
                    <td className="px-4 py-3 text-center">
                      {cat.product_count > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                          <Package className="h-3 w-3" />
                          {cat.product_count} sản phẩm
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">
                          Chưa có SP
                        </span>
                      )}
                    </td>

                    {/* Ngày tạo */}
                    <td className="px-4 py-3 text-stone-500 whitespace-nowrap">
                      {formatDateVN(cat.createdate)}
                    </td>

                    {/* Thao tác */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenDetailModal(cat)}
                          className={`rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 ${focusRing}`}
                          title="Xem chi tiết & danh sách sản phẩm"
                          aria-label={`Xem chi tiết danh mục ${cat.category_name}`}
                        >
                          <Eye className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(cat)}
                          className={`rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 ${focusRing}`}
                          title="Chỉnh sửa danh mục"
                          aria-label={`Chỉnh sửa danh mục ${cat.category_name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenDeleteModal(cat)}
                          className={`rounded-md p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-700 ${focusRing}`}
                          title="Xóa danh mục"
                          aria-label={`Xóa danh mục ${cat.category_name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        <TablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          currentCount={categories.length}
          itemsPerPage={pagination.itemsPerPage}
          onPageChange={(page) => setCurrentPage(page)}
          itemLabel="danh mục"
          loading={loading}
          className="border-t border-stone-200 px-4 py-3"
        />
      </div>

      {/* ── Modal Thêm danh mục mới ──────────────────────────── */}
      {isCreateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-category-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 id="create-category-title" className="text-base font-bold text-stone-900">
                  Thêm danh mục sản phẩm mới
                </h3>
                <p className="mt-0.5 text-xs text-stone-500">
                  Phân loại nhóm nội thất phục vụ quản lý sản phẩm
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className={`rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 ${focusRing}`}
                aria-label="Đóng modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="create_category_code" className="block text-xs font-semibold text-stone-700">
                  Mã danh mục <span className="text-red-600">*</span>
                </label>
                <input
                  id="create_category_code"
                  type="text"
                  required
                  value={createForm.category_code}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      category_code: e.target.value.toUpperCase().replace(/\s+/g, '-'),
                    })
                  }
                  placeholder="VD: TABLE, CHAIR, SOFA..."
                  className={`mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-mono text-xs text-stone-900 placeholder:text-stone-400 ${focusRing}`}
                />
                <p className="mt-1 text-[11px] text-stone-500">
                  Chỉ gồm chữ in hoa không dấu, số và gạch nối. Mã được tự động gợi ý.
                </p>
              </div>

              <div>
                <label htmlFor="create_category_name" className="block text-xs font-semibold text-stone-700">
                  Tên danh mục <span className="text-red-600">*</span>
                </label>
                <input
                  id="create_category_name"
                  type="text"
                  required
                  value={createForm.category_name}
                  onChange={(e) => setCreateForm({ ...createForm, category_name: e.target.value })}
                  placeholder="VD: Bàn trà, Tủ đầu giường..."
                  className={`mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 ${focusRing}`}
                />
              </div>

              <div>
                <label htmlFor="create_description" className="block text-xs font-semibold text-stone-700">
                  Mô tả danh mục
                </label>
                <textarea
                  id="create_description"
                  rows={3}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Ghi chú thêm về quy cách, phạm vi của danh mục..."
                  className={`mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 ${focusRing}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={submitting}
                  className={`rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 ${focusRing}`}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-50 ${focusRing}`}
                >
                  {submitting && <RotateCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Tạo danh mục</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Chỉnh sửa danh mục ─────────────────────────── */}
      {isEditOpen && selectedCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-category-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 id="edit-category-title" className="text-base font-bold text-stone-900">
                  Chỉnh sửa danh mục
                </h3>
                <p className="mt-0.5 text-xs text-stone-500">
                  Mã danh mục: <span className="font-mono font-semibold">{selectedCategory.category_code}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className={`rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 ${focusRing}`}
                aria-label="Đóng modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700">
                  Mã danh mục (Cố định)
                </label>
                <input
                  type="text"
                  disabled
                  value={selectedCategory.category_code}
                  className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 font-mono text-xs text-stone-500 cursor-not-allowed"
                />
                <p className="mt-1 text-[11px] text-stone-500">
                  Không thể thay đổi mã danh mục để bảo toàn liên kết đơn hàng và sản phẩm.
                </p>
              </div>

              <div>
                <label htmlFor="edit_category_name" className="block text-xs font-semibold text-stone-700">
                  Tên danh mục <span className="text-red-600">*</span>
                </label>
                <input
                  id="edit_category_name"
                  type="text"
                  required
                  value={editForm.category_name}
                  onChange={(e) => setEditForm({ ...editForm, category_name: e.target.value })}
                  placeholder="VD: Bàn ăn gỗ sồi..."
                  className={`mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 ${focusRing}`}
                />
              </div>

              <div>
                <label htmlFor="edit_description" className="block text-xs font-semibold text-stone-700">
                  Mô tả danh mục
                </label>
                <textarea
                  id="edit_description"
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  placeholder="Mô tả danh mục..."
                  className={`mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 ${focusRing}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  disabled={submitting}
                  className={`rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 ${focusRing}`}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-50 ${focusRing}`}
                >
                  {submitting && <RotateCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Chi tiết danh mục & Danh sách sản phẩm ─────── */}
      {isDetailOpen && selectedCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-category-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-2xl rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 id="detail-category-title" className="text-base font-bold text-stone-900">
                  Chi tiết danh mục: {selectedCategory.category_name}
                </h3>
                <p className="mt-0.5 text-xs text-stone-500">
                  Mã: <span className="font-mono font-semibold">{selectedCategory.category_code}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className={`rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 ${focusRing}`}
                aria-label="Đóng modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Thẻ tóm tắt thông tin */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl bg-stone-50 p-3.5 text-xs">
                <div>
                  <span className="block text-stone-500">Mã danh mục</span>
                  <span className="mt-0.5 font-mono font-bold text-stone-900">
                    {selectedCategory.category_code}
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Tên danh mục</span>
                  <span className="mt-0.5 font-semibold text-stone-900">
                    {selectedCategory.category_name}
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Số sản phẩm</span>
                  <span className="mt-0.5 font-bold text-emerald-700">
                    {detailData?.products?.length ?? selectedCategory.product_count} sản phẩm
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Ngày tạo</span>
                  <span className="mt-0.5 font-medium text-stone-900">
                    {formatDateVN(selectedCategory.createdate)}
                  </span>
                </div>
              </div>

              {selectedCategory.description && (
                <div className="rounded-lg border border-stone-100 bg-stone-50/50 p-3 text-xs">
                  <span className="font-semibold text-stone-700">Mô tả: </span>
                  <span className="text-stone-600">{selectedCategory.description}</span>
                </div>
              )}

              {/* Danh sách sản phẩm liên kết */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2">
                  Danh sách sản phẩm thuộc danh mục ({detailData?.products?.length || 0})
                </h4>

                {loadingDetail ? (
                  <div className="py-8 text-center text-xs text-stone-500">
                    <RotateCw className="mx-auto h-5 w-5 animate-spin text-stone-400 mb-2" />
                    Đang tải danh sách sản phẩm...
                  </div>
                ) : !detailData?.products || detailData.products.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-xs text-stone-500">
                    <Package className="mx-auto h-6 w-6 text-stone-300 mb-2" />
                    Danh mục này hiện chưa có sản phẩm nào.
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-stone-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 sticky top-0 border-b border-stone-200 text-stone-600 font-semibold">
                        <tr>
                          <th className="px-3 py-2">Mã SP</th>
                          <th className="px-3 py-2">Tên sản phẩm</th>
                          <th className="px-3 py-2 text-right">Đơn giá</th>
                          <th className="px-3 py-2 text-center">Tồn kho</th>
                          <th className="px-3 py-2 text-center">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 text-stone-700">
                        {detailData.products.map((p) => (
                          <tr key={p.product_id} className="hover:bg-stone-50/60">
                            <td className="px-3 py-2 font-mono font-medium text-stone-900">
                              {p.product_code}
                            </td>
                            <td className="px-3 py-2 font-medium">{p.product_name}</td>
                            <td className="px-3 py-2 text-right font-medium text-stone-900">
                              {formatVND(p.regular_price)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  p.stock_quantity > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {p.stock_quantity}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-700">
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-stone-100 pt-4 mt-4">
              <button
                type="button"
                onClick={() => {
                  setIsDetailOpen(false);
                  handleOpenEditModal(selectedCategory);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 ${focusRing}`}
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Chỉnh sửa thông tin</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className={`rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 ${focusRing}`}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Xác nhận xóa danh mục ──────────────────────── */}
      {isDeleteOpen && selectedCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-category-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            {deleteConflict ? (
              // Trường hợp bị chặn 409 do đang có sản phẩm liên kết
              <div>
                <div className="flex items-center gap-3 text-red-700">
                  <div className="rounded-full bg-red-100 p-2.5">
                    <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="delete-category-title" className="text-base font-bold text-stone-900">
                      Không thể xóa danh mục
                    </h3>
                    <p className="text-xs text-stone-500">Ràng buộc toàn vẹn dữ liệu xưởng</p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-red-200 bg-red-50/60 p-4 text-xs text-red-800">
                  <p className="font-semibold">{deleteConflict.message}</p>
                  <p className="mt-2 text-stone-600">
                    Để xóa danh mục này, bạn cần truy cập trang{' '}
                    <span className="font-semibold text-stone-900">Quản lý Sản phẩm</span> và chuyển các sản
                    phẩm thuộc danh mục sang một nhóm khác hoặc xóa các sản phẩm đó.
                  </p>
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsDeleteOpen(false)}
                    className={`rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 ${focusRing}`}
                  >
                    Đã hiểu
                  </button>
                </div>
              </div>
            ) : selectedCategory.product_count > 0 ? (
              // Cảnh báo trước khi bấm xóa nếu đã biết có sản phẩm
              <div>
                <div className="flex items-center gap-3 text-amber-700">
                  <div className="rounded-full bg-amber-100 p-2.5">
                    <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="delete-category-title" className="text-base font-bold text-stone-900">
                      Cảnh báo: Danh mục đang có sản phẩm
                    </h3>
                    <p className="text-xs text-stone-500">
                      Danh mục <span className="font-semibold">{selectedCategory.category_name}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-800">
                  Danh mục này hiện đang liên kết với{' '}
                  <span className="font-bold">{selectedCategory.product_count} sản phẩm</span> trong kho thành
                  phẩm. Hệ thống không cho phép xóa danh mục khi còn sản phẩm liên kết để tránh lỗi dữ liệu.
                </div>

                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsDeleteOpen(false)}
                    className={`rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 ${focusRing}`}
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDeleteOpen(false);
                      handleOpenDetailModal(selectedCategory);
                    }}
                    className={`rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 ${focusRing}`}
                  >
                    Xem sản phẩm liên kết
                  </button>
                </div>
              </div>
            ) : (
              // Cho phép xác nhận xóa khi không có sản phẩm nào
              <div>
                <div className="flex items-center gap-3 text-red-700">
                  <div className="rounded-full bg-red-100 p-2.5">
                    <Trash2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="delete-category-title" className="text-base font-bold text-stone-900">
                      Xác nhận xóa danh mục
                    </h3>
                    <p className="text-xs text-stone-500">Hành động này không thể hoàn tác</p>
                  </div>
                </div>

                <p className="mt-4 text-xs text-stone-600 leading-relaxed">
                  Bạn có chắc chắn muốn xóa danh mục{' '}
                  <span className="font-semibold text-stone-900">{selectedCategory.category_name}</span> (Mã:{' '}
                  <span className="font-mono font-semibold text-stone-900">
                    {selectedCategory.category_code}
                  </span>
                  )? Dữ liệu danh mục sẽ bị xóa hoàn toàn khỏi cơ sở dữ liệu xưởng.
                </p>

                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsDeleteOpen(false)}
                    disabled={submitting}
                    className={`rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 ${focusRing}`}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSubmit}
                    disabled={submitting}
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50 ${focusRing}`}
                  >
                    {submitting && <RotateCw className="h-3.5 w-3.5 animate-spin" />}
                    <span>Xác nhận xóa</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
