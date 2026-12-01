// =========================================================
// CreateOrderRequestPage.jsx
// Màn hình TẠO YÊU CẦU ĐẶT ĐÓNG NỘI THẤT THEO YÊU CẦU (Role Sale)
// Tiếp nhận kích thước thực tế, ảnh phác thảo, loại gỗ, màu sơn và gửi Chủ xưởng thẩm định
// =========================================================

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FileText,
  Plus,
  Trash2,
  RotateCw,
  X,
  Send,
  Maximize2,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getProductMetadata,
  getRequestById,
  createSalesOrderRequest,
  updateSalesOrderRequest,
  uploadRequestImages,
  createRequestMaterial,
  createRequestColor,
  getSaleCustomers,
} from '../../services/saleOrderService';
import { CreatableCombobox } from '../../components/common/CreatableCombobox';
import { formatVND, formatDateVN } from '../../utils/formatters';

const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Tính ngày hoàn thiện tối thiểu (cách hôm nay ít nhất 10 ngày)
const getMinExpectedDate = (days = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
};

const formatDateInputStr = (dateObj) => {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// Khởi tạo 1 sản phẩm rỗng
const createEmptyItem = () => ({
  id: Date.now() + Math.random(),
  itemName: '',
  categoryId: '',
  roomId: '',
  materialId: '',
  colorId: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  quantity: 1,
  unitPrice: '',
  technicalNotes: '',
  images: [], // Danh sách ảnh riêng của món này: [{ id, imageUrl }]
  uploading: false,
});

const createEmptyCustomerInfo = () => ({
  customerAccountId: null,
  title: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  deliveryAddress: '',
  expectedDate: '',
  orderType: 'CUSTOM',
});

const EDITABLE_CUSTOM_STATUSES = ['PENDING', 'DESIGNING', 'REQUEST_CHANGE'];

export const CreateOrderRequestPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('editId');
  const isEditMode = Boolean(editId);

  const [refreshing, setRefreshing] = useState(false);
  const [loadingRequest, setLoadingRequest] = useState(false);
  const [editingRequestCode, setEditingRequestCode] = useState('');
  const minExpectedDate = useMemo(() => getMinExpectedDate(10), []);
  const minExpectedDateStr = useMemo(() => formatDateInputStr(minExpectedDate), [minExpectedDate]);
  const todayStr = useMemo(() => formatDateInputStr(new Date()), []);

  // ── 1. Metadata từ API hệ thống (Danh mục, phòng, vật liệu, màu sắc) ──
  const [metadata, setMetadata] = useState({
    categories: [],
    rooms: [],
    materials: [],
    colors: [],
  });
  const [loadingMetadata, setLoadingMetadata] = useState(true);

  // ── 2. Thông tin khách hàng & Tên đơn hàng ──
  const [customerInfo, setCustomerInfo] = useState(createEmptyCustomerInfo);

  // Autocomplete khách hàng (giống Tạo đơn tại quầy)
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [activeDropdownField, setActiveDropdownField] = useState(null); // 'name' | 'phone' | null
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const searchTimeoutRef = useRef(null);
  const customerDropdownRef = useRef(null);

  // ── 3. Danh sách sản phẩm kỹ thuật - Mỗi món có mảng ảnh riêng ──
  const [items, setItems] = useState(() => [createEmptyItem()]);

  // Modal xem ảnh phóng to (Lightbox)
  const [previewImageModal, setPreviewImageModal] = useState(null);

  // Modal tóm tắt thông tin trước khi gửi
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // ── Tải metadata chuẩn từ API ──
  const fetchMetadata = useCallback(async () => {
    try {
      setLoadingMetadata(true);
      const res = await getProductMetadata();
      if (res.data) {
        const rawCats = res.data.categories || [];
        const rawRooms = res.data.rooms || [];
        const rawMats = res.data.materials || [];
        const rawColors = res.data.colors || [];

        setMetadata({
          categories: rawCats.map((c, idx) => ({
            categoryId: c.categoryId ?? c.category_id ?? `cat-${idx}`,
            categoryName: c.categoryName ?? c.category_name ?? '',
            categoryCode: c.categoryCode ?? c.category_code ?? '',
          })),
          rooms: rawRooms.map((r, idx) => ({
            roomId: r.roomId ?? r.room_id ?? `room-${idx}`,
            roomName: r.roomName ?? r.room_name ?? '',
            roomCode: r.roomCode ?? r.room_code ?? '',
          })),
          materials: rawMats.map((m, idx) => ({
            materialId: m.materialId ?? m.material_id ?? `mat-${idx}`,
            materialName: m.materialName ?? m.material_name ?? '',
            materialCode: m.materialCode ?? m.material_code ?? '',
          })),
          colors: rawColors.map((col, idx) => ({
            colorId: col.colorId ?? col.color_id ?? `col-${idx}`,
            colorName: col.colorName ?? col.color_name ?? '',
            colorCode: col.colorCode ?? col.color_code ?? '',
            hexValue: col.hexValue ?? col.hex_value ?? '',
          })),
        });
      }
    } catch (err) {
      console.error('Lỗi khi tải metadata:', err);
      toast.error('Không thể tải danh mục sản phẩm từ hệ thống.');
    } finally {
      setLoadingMetadata(false);
    }
  }, []);

  const loadEditingRequest = useCallback(async () => {
    if (!editId) return;
    try {
      setLoadingRequest(true);
      const res = await getRequestById(editId);
      const detail = res?.data ?? res?.request ?? null;

      if (!detail) {
        toast.error('Không tìm thấy yêu cầu cần chỉnh sửa.');
        navigate('/sale/requests');
        return;
      }

      if (detail.orderType !== 'CUSTOM' || !EDITABLE_CUSTOM_STATUSES.includes(detail.status)) {
        toast.error('Chỉ có thể chỉnh sửa yêu cầu đặt đóng khi Chủ xưởng chưa duyệt.');
        navigate('/sale/requests');
        return;
      }

      setEditingRequestCode(detail.requestCode || '');
      setCustomerInfo({
        customerAccountId: detail.customerAccountId || null,
        title: detail.title || '',
        contactName: detail.contactName || detail.customerName || '',
        contactPhone: detail.contactPhone || detail.customerPhone || '',
        contactEmail: detail.contactEmail || detail.customerEmail || '',
        deliveryAddress: detail.deliveryAddress || '',
        expectedDate: detail.expectedDate ? String(detail.expectedDate).slice(0, 10) : '',
        orderType: detail.orderType || 'CUSTOM',
      });

      const generalCustomerImgs = (detail.images || []).filter(
        (img) => img?.imageUrl && !img.isOwnerDesign && img.imageType !== 'OWNER_DESIGN'
      );

      const mappedItems = (detail.items || []).map((it, idx) => {
        const itemImgs = (it.images || []).filter(
          (img) => img?.imageUrl && !img.isOwnerDesign && img.imageType !== 'OWNER_DESIGN'
        );
        const effectiveImgs = itemImgs.length > 0 ? itemImgs : (idx === 0 ? generalCustomerImgs : []);

        return {
          id: it.requestItemId || (Date.now() + idx + Math.random()),
          requestItemId: it.requestItemId || null,
          itemName: it.itemName || '',
          categoryId: it.categoryId ? String(it.categoryId) : '',
          roomId: it.roomId ? String(it.roomId) : '',
          materialId: it.materialId ? String(it.materialId) : '',
          colorId: it.colorId ? String(it.colorId) : '',
          lengthCm: it.lengthCm ?? '',
          widthCm: it.widthCm ?? '',
          heightCm: it.heightCm ?? '',
          quantity: it.quantity || 1,
          unitPrice: it.unitPrice ?? '',
          technicalNotes: it.technicalNotes || it.description || '',
          images: effectiveImgs.map((img, iIdx) => ({
            id: img.imageId || img.requestImageId || `${Date.now()}-${idx}-${iIdx}`,
            imageUrl: img.imageUrl,
          })),
          uploading: false,
        };
      });

      setItems(mappedItems.length > 0 ? mappedItems : [createEmptyItem()]);
    } catch (err) {
      console.error('Lỗi tải chi tiết yêu cầu để chỉnh sửa:', err);
      toast.error(err.response?.data?.message || 'Không thể tải thông tin yêu cầu để chỉnh sửa.');
      navigate('/sale/requests');
    } finally {
      setLoadingRequest(false);
    }
  }, [editId, navigate]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  useEffect(() => {
    if (isEditMode) {
      loadEditingRequest();
    }
  }, [isEditMode, loadEditingRequest]);

  // Tự động điền khách hàng khi quay lại từ trang Quản lý khách hàng
  useEffect(() => {
    if (isEditMode) return;
    const pName = searchParams.get('customerName') || searchParams.get('name');
    const pPhone = searchParams.get('customerPhone') || searchParams.get('phone');
    const pEmail = searchParams.get('customerEmail') || searchParams.get('email');
    const pAddress = searchParams.get('customerAddress') || searchParams.get('address');
    const pId = searchParams.get('customerAccountId');

    if (pName || pPhone || pId) {
      const custObj = {
        customerAccountId: pId ? Number(pId) : null,
        fullName: pName || '',
        phoneNumber: pPhone || '',
        email: pEmail || '',
        address: pAddress || '',
      };
      setCustomerInfo((prev) => ({
        ...prev,
        customerAccountId: custObj.customerAccountId,
        contactName: custObj.fullName || prev.contactName,
        contactPhone: custObj.phoneNumber || prev.contactPhone,
        contactEmail: custObj.email || prev.contactEmail,
        deliveryAddress: custObj.address || prev.deliveryAddress,
      }));
      setSelectedCustomer(custObj);
      toast.success(`Đã tự động chọn khách hàng: ${custObj.fullName || custObj.phoneNumber}`);
    }
  }, [isEditMode, searchParams]);

  // Tìm kiếm khách hàng khi gõ (debounce 250ms)
  const handleCustomerQueryChange = useCallback((value, field) => {
    setActiveDropdownField(field);
    setSelectedCustomer(null);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!value || !value.trim()) {
      setCustomerSuggestions([]);
      setSearchingCustomers(false);
      return;
    }

    setSearchingCustomers(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await getSaleCustomers({ search: value.trim(), mode: 'dropdown' });
        setCustomerSuggestions(res?.customers ?? res?.data ?? []);
      } catch (err) {
        console.error('Lỗi tìm kiếm khách hàng:', err);
      } finally {
        setSearchingCustomers(false);
      }
    }, 250);
  }, []);

  const handleSelectCustomer = (customer) => {
    setCustomerInfo((prev) => ({
      ...prev,
      customerAccountId: customer.customerAccountId ?? null,
      contactName: customer.fullName || prev.contactName,
      contactPhone: customer.phoneNumber || prev.contactPhone,
      contactEmail: customer.email || prev.contactEmail,
      deliveryAddress: customer.address || prev.deliveryAddress,
    }));
    setSelectedCustomer(customer);
    setActiveDropdownField(null);
    setCustomerSuggestions([]);
    toast.success(`Đã chọn khách hàng: ${customer.fullName || customer.phoneNumber}`);
  };

  const handleUnlinkCustomer = () => {
    setSelectedCustomer(null);
    setCustomerInfo((prev) => ({
      ...prev,
      customerAccountId: null,
    }));
  };

  const handleNavigateToCreateCustomer = () => {
    const params = new URLSearchParams();
    params.set('action', 'create');
    params.set('returnUrl', '/sale/requests/create');
    if (customerInfo.contactName.trim()) params.set('name', customerInfo.contactName.trim());
    if (customerInfo.contactPhone.trim()) params.set('phone', customerInfo.contactPhone.trim());
    if (customerInfo.contactEmail.trim()) params.set('email', customerInfo.contactEmail.trim());
    navigate(`/sale/customers?${params.toString()}`);
  };

  useEffect(() => {
    function handleClickOutside(event) {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(event.target)) {
        setActiveDropdownField(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  // ── Làm mới biểu mẫu ──
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchMetadata();
      if (isEditMode) {
        await loadEditingRequest();
        toast.success('Đã tải lại dữ liệu yêu cầu.');
      } else {
        setCustomerInfo(createEmptyCustomerInfo());
        setSelectedCustomer(null);
        setCustomerSuggestions([]);
        setActiveDropdownField(null);
        setItems([createEmptyItem()]);
        toast.success('Đã làm mới biểu mẫu.');
      }
    } finally {
      setRefreshing(false);
    }
  };

  // ── Thêm mới Chất liệu (Loại gỗ) từ Combobox ──
  const handleCreateMaterial = async (name, extra = {}) => {
    try {
      const res = await createRequestMaterial({ material_name: name, ...extra });
      const raw = res.data || res;
      const normalizedMat = {
        materialId: raw.materialId ?? raw.material_id,
        materialName: raw.materialName ?? raw.material_name,
        materialCode: raw.materialCode ?? raw.material_code ?? '',
      };
      toast.success(`Đã thêm chất liệu mới: "${normalizedMat.materialName}"`);
      setMetadata((prev) => ({
        ...prev,
        materials: [
          ...(prev.materials || []).filter((m) => String(m.materialId) !== String(normalizedMat.materialId)),
          normalizedMat,
        ],
      }));
      return normalizedMat;
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message || 'Lỗi khi thêm chất liệu mới';
      toast.error(errorMsg);
      throw err;
    }
  };

  // ── Thêm mới Màu sắc (Màu sơn) từ Combobox ──
  const handleCreateColor = async (name, extra = {}) => {
    try {
      const res = await createRequestColor({ color_name: name, ...extra });
      const raw = res.data || res;
      const normalizedCol = {
        colorId: raw.colorId ?? raw.color_id,
        colorName: raw.colorName ?? raw.color_name,
        colorCode: raw.colorCode ?? raw.color_code ?? '',
        hexValue: raw.hexValue ?? raw.hex_value ?? '#8B5A2B',
      };
      toast.success(`Đã thêm màu sắc mới: "${normalizedCol.colorName}"`);
      setMetadata((prev) => ({
        ...prev,
        colors: [
          ...(prev.colors || []).filter((c) => String(c.colorId) !== String(normalizedCol.colorId)),
          normalizedCol,
        ],
      }));
      return normalizedCol;
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message || 'Lỗi khi thêm màu sắc mới';
      toast.error(errorMsg);
      throw err;
    }
  };

  // ── Thêm / xóa sản phẩm ──
  const handleAddItem = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const handleRemoveItem = (itemId) => {
    if (items.length <= 1) {
      toast.error('Đơn yêu cầu phải có ít nhất một sản phẩm.');
      return;
    }
    setItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleItemChange = (itemId, field, value) => {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, [field]: value } : it))
    );
  };

  // ── Upload ảnh riêng cho từng sản phẩm ──
  const handleItemFileUpload = async (itemId, fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      toast.error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).');
      return;
    }

    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, uploading: true } : it))
    );

    try {
      const res = await uploadRequestImages(files);
      const uploadedUrls = res.urls || res.images || [];

      if (!uploadedUrls || uploadedUrls.length === 0) {
        throw new Error('Máy chủ không trả về URL hình ảnh.');
      }

      const newImgs = uploadedUrls.map((url, idx) => ({
        id: Date.now() + Math.random() + idx,
        imageUrl: url,
      }));

      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? { ...it, images: [...it.images, ...newImgs], uploading: false }
            : it
        )
      );

      toast.success(`Đã thêm ${uploadedUrls.length} ảnh cho sản phẩm.`);
    } catch (err) {
      console.error('Lỗi khi tải ảnh lên:', err);
      toast.error(err.response?.data?.message || err.message || 'Lỗi khi tải ảnh lên.');
      setItems((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, uploading: false } : it))
      );
    }
  };

  const handleRemoveItemImage = (itemId, imageId) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? { ...it, images: it.images.filter((img) => img.id !== imageId) }
          : it
      )
    );
  };

  // ── Tính tổng kinh phí ước tính ──
  const totalEstimatedAmount = useMemo(() => {
    return items.reduce((sum, it) => {
      const price = Number(it.unitPrice) || 0;
      const qty = Number(it.quantity) || 1;
      return sum + price * qty;
    }, 0);
  }, [items]);

  // ── Validate form trước khi mở modal tóm tắt ──
  const handleValidateAndOpenSummary = (e) => {
    e.preventDefault();

    if (!customerInfo.title.trim()) {
      toast.error('Vui lòng nhập tên đơn hàng / tên dự án nội thất.');
      return;
    }
    if (!customerInfo.contactName.trim()) {
      toast.error('Vui lòng nhập họ tên khách hàng.');
      return;
    }
    if (!customerInfo.contactPhone.trim()) {
      toast.error('Vui lòng nhập số điện thoại khách hàng.');
      return;
    }
    if (!PHONE_REGEX.test(customerInfo.contactPhone.trim())) {
      toast.error('Số điện thoại khách hàng không hợp lệ (từ 7 đến 20 ký tự số).');
      return;
    }
    if (!customerInfo.contactEmail.trim()) {
      toast.error('Vui lòng nhập địa chỉ email khách hàng.');
      return;
    }
    if (!EMAIL_REGEX.test(customerInfo.contactEmail.trim())) {
      toast.error('Địa chỉ email khách hàng không đúng định dạng.');
      return;
    }
    if (!customerInfo.deliveryAddress.trim()) {
      toast.error('Vui lòng nhập địa chỉ giao hàng & lắp đặt.');
      return;
    }
    if (!customerInfo.expectedDate) {
      toast.error('Vui lòng chọn ngày hẹn hoàn thiện.');
      return;
    }

    const selDate = new Date(customerInfo.expectedDate);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDate = new Date(selDate.getFullYear(), selDate.getMonth(), selDate.getDate());
    const diffDays = Math.round((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      toast.error('Ngày mong muốn hoàn thiện không thể ở trong quá khứ.');
      return;
    }
    if (!isEditMode && diffDays < 10) {
      toast.error(
        `Ngày mong muốn hoàn thiện phải cách thời điểm tạo đơn ít nhất 10 ngày (sớm nhất từ ngày ${formatDateVN(minExpectedDate)}).`
      );
      return;
    }

    if (items.length === 0) {
      toast.error('Vui lòng nhập ít nhất một sản phẩm vào yêu cầu.');
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const itemLabel = it.itemName.trim() || `thứ ${i + 1}`;
      if (!it.itemName.trim()) {
        toast.error(`Sản phẩm thứ ${i + 1} chưa có tên sản phẩm.`);
        return;
      }
      if (!it.categoryId) {
        toast.error(`Vui lòng chọn danh mục cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (!it.roomId) {
        toast.error(`Vui lòng chọn không gian phòng cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (!it.materialId) {
        toast.error(`Vui lòng chọn chất liệu / loại gỗ cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (!it.colorId) {
        toast.error(`Vui lòng chọn màu sắc / vân sơn cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (!it.quantity || Number(it.quantity) <= 0) {
        toast.error(`Số lượng sản phẩm "${itemLabel}" phải lớn hơn 0.`);
        return;
      }
      if (it.lengthCm === '' || it.lengthCm === null || it.lengthCm === undefined || Number(it.lengthCm) <= 0) {
        toast.error(`Vui lòng nhập chiều dài (cm) hợp lệ cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (it.widthCm === '' || it.widthCm === null || it.widthCm === undefined || Number(it.widthCm) <= 0) {
        toast.error(`Vui lòng nhập chiều rộng / sâu (cm) hợp lệ cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (it.heightCm === '' || it.heightCm === null || it.heightCm === undefined || Number(it.heightCm) <= 0) {
        toast.error(`Vui lòng nhập chiều cao (cm) hợp lệ cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (it.unitPrice === '' || it.unitPrice === null || it.unitPrice === undefined || Number(it.unitPrice) <= 0) {
        toast.error(`Vui lòng nhập đơn giá tạm tính lớn hơn 0 cho sản phẩm "${itemLabel}".`);
        return;
      }
      if (!it.technicalNotes || !it.technicalNotes.trim()) {
        toast.error(`Vui lòng nhập mô tả chi tiết & yêu cầu kỹ thuật cho sản phẩm "${itemLabel}".`);
        return;
      }
    }

    setSummaryModalOpen(true);
  };

  // ── Gửi đơn yêu cầu lên Owner thẩm định ──
  const handleConfirmSubmit = async () => {
    try {
      setSubmitting(true);

      const generatedTitle =
        customerInfo.title.trim() ||
        `${customerInfo.contactName.trim()} - Đơn đặt đóng nội thất theo yêu cầu`;

      const payload = {
        customerAccountId: customerInfo.customerAccountId,
        contactName: customerInfo.contactName.trim(),
        contactPhone: customerInfo.contactPhone.trim(),
        contactEmail: customerInfo.contactEmail.trim() || null,
        deliveryAddress: customerInfo.deliveryAddress.trim(),
        title: generatedTitle,
        expectedDate: customerInfo.expectedDate || null,
        orderType: customerInfo.orderType || 'CUSTOM',
        items: items.map((it) => ({
          requestItemId: null,
          itemName: it.itemName.trim(),
          categoryId: it.categoryId ? Number(it.categoryId) : null,
          roomId: it.roomId ? Number(it.roomId) : null,
          materialId: it.materialId ? Number(it.materialId) : null,
          colorId: it.colorId ? Number(it.colorId) : null,
          lengthCm: it.lengthCm ? Number(it.lengthCm) : null,
          widthCm: it.widthCm ? Number(it.widthCm) : null,
          heightCm: it.heightCm ? Number(it.heightCm) : null,
          quantity: Number(it.quantity) || 1,
          unitPrice: it.unitPrice ? Number(it.unitPrice) : 0,
          technicalNotes: it.technicalNotes?.trim() || null,
          images: (it.images || []).map((img, imgIdx) => ({
            imageUrl: typeof img === 'string' ? img : img.imageUrl,
            requestItemId: null,
            sortOrder: imgIdx,
          })),
        })),
        images: items.flatMap((it, itemIdx) =>
          (it.images || []).map((img, imgIdx) => ({
            imageUrl: typeof img === 'string' ? img : img.imageUrl,
            requestItemId: null,
            itemIndex: itemIdx,
            sortOrder: imgIdx,
          }))
        ),
      };

      if (isEditMode) {
        await updateSalesOrderRequest(editId, payload);
        toast.success('Cập nhật yêu cầu thiết kế thành công');
      } else {
        await createSalesOrderRequest(payload);
        toast.success('Đã gửi yêu cầu đặt đóng cho Chủ xưởng thẩm định');
      }

      setSummaryModalOpen(false);
      navigate('/sale/requests');
    } catch (err) {
      console.error('Lỗi khi gửi yêu cầu:', err);
      toast.error(err.response?.data?.message || err.message || 'Lỗi khi gửi yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCustomerDropdown = (field) => {
    if (activeDropdownField !== field) return null;
    const isPhone = field === 'phone';
    const emptyMessage = isPhone
      ? 'Không tìm thấy số điện thoại'
      : 'Không tìm thấy khách hàng trùng khớp';

    return (
      <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-stone-200 bg-white p-1 shadow-lg">
        {searchingCustomers ? (
          <div className="flex items-center justify-center gap-2 p-3 text-xs text-stone-500">
            <RotateCw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none text-stone-400" />
            <span>{isPhone ? 'Đang tìm...' : 'Đang tìm khách hàng...'}</span>
          </div>
        ) : customerSuggestions.length > 0 ? (
          customerSuggestions.map((cust) => (
            <button
              key={cust.customerAccountId}
              type="button"
              onClick={() => handleSelectCustomer(cust)}
              className="flex w-full flex-col gap-0.5 rounded-md px-2.5 py-1.5 text-left hover:bg-stone-50 transition motion-reduce:transition-none"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={isPhone ? 'font-mono font-semibold text-stone-900' : 'font-semibold text-stone-900'}>
                  {isPhone ? cust.phoneNumber : cust.fullName}
                </span>
                <span className={isPhone ? 'text-stone-600 truncate' : 'font-mono text-stone-600'}>
                  {isPhone ? cust.fullName : cust.phoneNumber}
                </span>
              </div>
              {!isPhone && (cust.email || cust.address) && (
                <span className="truncate text-[11px] text-stone-500">
                  {[cust.email, cust.address].filter(Boolean).join(' • ')}
                </span>
              )}
            </button>
          ))
        ) : (
          <div className="p-2.5 text-center text-xs text-stone-500 space-y-2">
            <p>{emptyMessage}</p>
            <button
              type="button"
              onClick={handleNavigateToCreateCustomer}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-100 transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Sang trang khách để tạo mới</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  if (loadingRequest) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-stone-500">
        <RotateCw className="h-6 w-6 animate-spin motion-reduce:animate-none text-stone-400 mb-2" />
        <p className="text-xs">Đang tải thông tin yêu cầu để chỉnh sửa...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 text-stone-900">
      {/* ── 1. TIÊU ĐỀ TRANG ─────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-stone-200 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
              {isEditMode ? 'Chỉnh sửa yêu cầu đặt đóng nội thất' : 'Tạo yêu cầu đặt đóng nội thất'}
            </h1>
            {isEditMode && editingRequestCode && (
              <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">
                #{editingRequestCode}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-stone-500 sm:text-sm">
            {isEditMode
              ? 'Cập nhật lại thông tin khách hàng, kích thước đo đạc hoặc ảnh mẫu trước khi Chủ xưởng duyệt.'
              : 'Tiếp nhận kích thước đo đạc thực tế, đính kèm ảnh phác thảo và gửi Chủ xưởng duyệt bản vẽ kỹ thuật.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            title="Tải lại danh mục vật liệu và làm mới biểu mẫu"
          >
            <RotateCw className={`h-3.5 w-3.5 text-stone-500 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/sale/requests')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            <FileText className="h-3.5 w-3.5 text-stone-500" />
            <span>Danh sách yêu cầu</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleValidateAndOpenSummary} className="space-y-6">
        {/* ── 2. HỒ SƠ KHÁCH HÀNG & DỰ ÁN ─────────────────────────── */}
        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <div>
              <h2 className="text-xs font-bold text-stone-900">
                1. Thông tin khách hàng &amp; địa điểm lắp đặt
              </h2>
              <p className="text-[11px] text-stone-500">
                Tìm kiếm khách hàng có sẵn để tự điền hoặc chuyển sang trang khách để tạo mới
              </p>
            </div>
            <button
              type="button"
              onClick={handleNavigateToCreateCustomer}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
              title="Tạo mới tài khoản khách hàng trên hệ thống"
            >
              <UserPlus className="h-3.5 w-3.5 text-stone-500" />
              <span>Thêm khách mới</span>
            </button>
          </div>

          {selectedCustomer && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
              <div className="flex items-center gap-2 truncate">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span className="truncate font-medium">
                  Đã chọn khách hàng: {customerInfo.contactName}
                  {customerInfo.contactPhone ? ` (${customerInfo.contactPhone})` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={handleUnlinkCustomer}
                className="shrink-0 text-[11px] font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Đổi
              </button>
            </div>
          )}

          <div ref={customerDropdownRef} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Tên đơn hàng */}
            <div className="md:col-span-3">
              <label htmlFor="request-title" className="block text-xs font-medium text-stone-700 mb-1">
                Tên đơn hàng / Tên dự án nội thất <span className="text-rose-600">*</span>
              </label>
              <input
                id="request-title"
                type="text"
                required
                value={customerInfo.title}
                onChange={(e) => setCustomerInfo((p) => ({ ...p, title: e.target.value }))}
                placeholder="VD: Nội thất phòng khách & phòng ngủ theo thiết kế riêng căn hộ A12 Sunrise City"
                className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
              />
            </div>

            {/* Họ tên khách hàng */}
            <div className="relative">
              <label htmlFor="request-contact-name" className="block text-xs font-medium text-stone-700 mb-1">
                Họ và tên khách hàng <span className="text-rose-600">*</span>
              </label>
              <input
                id="request-contact-name"
                type="text"
                required
                value={customerInfo.contactName}
                onFocus={() => handleCustomerQueryChange(customerInfo.contactName, 'name')}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setCustomerInfo((p) => ({ ...p, contactName: nextVal, customerAccountId: null }));
                  handleCustomerQueryChange(nextVal, 'name');
                }}
                placeholder="Nhập hoặc tìm theo họ tên..."
                className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
              />

              {renderCustomerDropdown('name')}
            </div>

            {/* Số điện thoại */}
            <div className="relative">
              <label htmlFor="request-contact-phone" className="block text-xs font-medium text-stone-700 mb-1">
                Số điện thoại liên hệ <span className="text-rose-600">*</span>
              </label>
              <input
                id="request-contact-phone"
                type="tel"
                required
                value={customerInfo.contactPhone}
                onFocus={() => handleCustomerQueryChange(customerInfo.contactPhone, 'phone')}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setCustomerInfo((p) => ({ ...p, contactPhone: nextVal, customerAccountId: null }));
                  handleCustomerQueryChange(nextVal, 'phone');
                }}
                placeholder="0912345678"
                className="w-full rounded-lg border border-stone-300 py-2 px-3 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
              />

              {renderCustomerDropdown('phone')}
            </div>

            {/* Email */}
            <div>
              <label htmlFor="request-contact-email" className="block text-xs font-medium text-stone-700 mb-1">
                Địa chỉ Email <span className="text-rose-600">*</span>
              </label>
              <input
                id="request-contact-email"
                type="email"
                required
                value={customerInfo.contactEmail}
                onChange={(e) => setCustomerInfo((p) => ({ ...p, contactEmail: e.target.value }))}
                placeholder="khachhang@gmail.com"
                className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
              />
            </div>

            {/* Địa chỉ giao hàng */}
            <div className="md:col-span-2">
              <label htmlFor="request-delivery-address" className="block text-xs font-medium text-stone-700 mb-1">
                Địa chỉ giao hàng &amp; lắp đặt <span className="text-rose-600">*</span>
              </label>
              <input
                id="request-delivery-address"
                type="text"
                required
                value={customerInfo.deliveryAddress}
                onChange={(e) => setCustomerInfo((p) => ({ ...p, deliveryAddress: e.target.value }))}
                placeholder="VD: Căn hộ A12-04 Chung cư Sunrise, 123 Nguyễn Hữu Thọ, Q.7, TP.HCM"
                className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs text-stone-900 placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
              />
            </div>

            {/* Ngày hẹn hoàn thiện */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="request-expected-date" className="text-xs font-medium text-stone-700">
                  Ngày hẹn hoàn thiện <span className="text-rose-600">*</span>
                </label>
                <span className="text-[10px] text-stone-500">&ge; 10 ngày</span>
              </div>
              <input
                id="request-expected-date"
                type="date"
                required
                min={isEditMode ? todayStr : minExpectedDateStr}
                value={customerInfo.expectedDate}
                onChange={(e) => setCustomerInfo((p) => ({ ...p, expectedDate: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs text-stone-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
              />
            </div>
          </div>
        </section>

        {/* ── 3. DANH MỤC SẢN PHẨM ĐẶT ĐÓNG THEO YÊU CẦU ────────────── */}
        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-stone-100 pb-3 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-stone-900">
                  2. Danh mục sản phẩm đặt đóng theo yêu cầu
                </h2>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                  {items.length} món
                </span>
              </div>
              <p className="text-[11px] text-stone-500">Khai báo kích thước đo đạc, chất liệu gỗ và bản vẽ phác thảo từng món</p>
            </div>

            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm sản phẩm</span>
            </button>
          </div>

          <div className="space-y-5">
            {items.map((it, index) => (
              <div
                key={it.id}
                className="rounded-lg border border-stone-200 bg-stone-50/50 p-4 space-y-4"
              >
                {/* Header sản phẩm */}
                <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
                  <span className="text-xs font-bold text-stone-900">
                    Sản phẩm #{index + 1}: {it.itemName || 'Chưa đặt tên'}
                  </span>

                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(it.id)}
                      className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 font-medium transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa món</span>
                    </button>
                  )}
                </div>

                {/* Các trường thông số kỹ thuật */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  {/* Tên sản phẩm */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Tên sản phẩm <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={it.itemName}
                      onChange={(e) => handleItemChange(it.id, 'itemName', e.target.value)}
                      placeholder="VD: Tủ quần áo 4 cánh lùa kịch trần"
                      className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs text-stone-900 placeholder:text-stone-400 bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                    />
                  </div>

                  {/* Danh mục */}
                  <div>
                    <label htmlFor={`item-category-${it.id}`} className="block text-xs font-medium text-stone-700 mb-1">
                      Danh mục <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id={`item-category-${it.id}`}
                      required
                      value={it.categoryId}
                      onChange={(e) => handleItemChange(it.id, 'categoryId', e.target.value)}
                      className="w-full rounded-lg border border-stone-300 py-2 px-2.5 text-xs text-stone-900 bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                    >
                      <option value="">-- Chọn danh mục --</option>
                      {metadata.categories.map((c, idx) => (
                        <option key={c.categoryId || idx} value={c.categoryId}>
                          {c.categoryName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Phòng */}
                  <div>
                    <label htmlFor={`item-room-${it.id}`} className="block text-xs font-medium text-stone-700 mb-1">
                      Không gian phòng <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id={`item-room-${it.id}`}
                      required
                      value={it.roomId}
                      onChange={(e) => handleItemChange(it.id, 'roomId', e.target.value)}
                      className="w-full rounded-lg border border-stone-300 py-2 px-2.5 text-xs text-stone-900 bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                    >
                      <option value="">-- Chọn không gian --</option>
                      {metadata.rooms.map((r, idx) => (
                        <option key={r.roomId || idx} value={r.roomId}>
                          {r.roomName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Chất liệu gỗ */}
                  <div className="md:col-span-2">
                    <CreatableCombobox
                      id={`item-material-${it.id}`}
                      label="Chất liệu / Loại gỗ xưởng"
                      required
                      value={it.materialId}
                      options={metadata.materials}
                      valueKey="materialId"
                      labelKey="materialName"
                      placeholder="Chọn hoặc gõ để thêm loại gỗ mới..."
                      onChange={(val) => handleItemChange(it.id, 'materialId', val)}
                      onCreate={handleCreateMaterial}
                    />
                  </div>

                  {/* Màu sắc */}
                  <div>
                    <CreatableCombobox
                      id={`item-color-${it.id}`}
                      label="Màu sắc / Vân sơn"
                      required
                      isColor
                      value={it.colorId}
                      options={metadata.colors}
                      valueKey="colorId"
                      labelKey="colorName"
                      colorKey="hexValue"
                      placeholder="Chọn hoặc gõ thêm màu..."
                      onChange={(val) => handleItemChange(it.id, 'colorId', val)}
                      onCreate={handleCreateColor}
                    />
                  </div>

                  {/* Số lượng */}
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Số lượng đặt <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={it.quantity}
                      onChange={(e) => handleItemChange(it.id, 'quantity', e.target.value)}
                      className="w-full rounded-lg border border-stone-300 py-2 px-3 text-xs font-semibold text-stone-900 bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                    />
                  </div>

                  {/* Kích thước kỹ thuật đo đạc (cm) */}
                  <div className="md:col-span-4 rounded-lg border border-stone-200 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between border-b border-stone-100 pb-1.5">
                      <span className="text-xs font-semibold text-stone-800">
                        Kích thước đo đạc thực tế (cm)
                      </span>
                      <span className="font-mono text-xs text-stone-600">
                        {[it.lengthCm, it.widthCm, it.heightCm].filter(Boolean).length > 0
                          ? `${it.lengthCm || 0} x ${it.widthCm || 0} x ${it.heightCm || 0} cm`
                          : 'Dài x Rộng x Cao'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor={`item-length-${it.id}`} className="text-[11px] text-stone-600 block mb-1">
                          Chiều dài (cm) <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id={`item-length-${it.id}`}
                          type="number"
                          min="1"
                          required
                          value={it.lengthCm}
                          onChange={(e) => handleItemChange(it.id, 'lengthCm', e.target.value)}
                          placeholder="220"
                          className="w-full rounded-md border border-stone-300 p-2 text-xs font-mono font-medium text-stone-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                        />
                      </div>
                      <div>
                        <label htmlFor={`item-width-${it.id}`} className="text-[11px] text-stone-600 block mb-1">
                          Chiều rộng / sâu (cm) <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id={`item-width-${it.id}`}
                          type="number"
                          min="1"
                          required
                          value={it.widthCm}
                          onChange={(e) => handleItemChange(it.id, 'widthCm', e.target.value)}
                          placeholder="60"
                          className="w-full rounded-md border border-stone-300 p-2 text-xs font-mono font-medium text-stone-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                        />
                      </div>
                      <div>
                        <label htmlFor={`item-height-${it.id}`} className="text-[11px] text-stone-600 block mb-1">
                          Chiều cao (cm) <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id={`item-height-${it.id}`}
                          type="number"
                          min="1"
                          required
                          value={it.heightCm}
                          onChange={(e) => handleItemChange(it.id, 'heightCm', e.target.value)}
                          placeholder="260"
                          className="w-full rounded-md border border-stone-300 p-2 text-xs font-mono font-medium text-stone-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Đơn giá tạm tính */}
                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor={`item-unit-price-${it.id}`} className="text-xs font-medium text-stone-700">
                        Đơn giá tạm tính (VND) - Chủ xưởng sẽ báo giá chính thức khi duyệt bản vẽ{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      {it.unitPrice > 0 && (
                        <span className="text-xs font-semibold font-mono text-stone-900">
                          Thành tiền: {formatVND((Number(it.unitPrice) || 0) * (Number(it.quantity) || 1))}
                        </span>
                      )}
                    </div>
                    <input
                      id={`item-unit-price-${it.id}`}
                      type="number"
                      min="1"
                      required
                      value={it.unitPrice}
                      onChange={(e) => handleItemChange(it.id, 'unitPrice', e.target.value)}
                      placeholder="VD: 15000000"
                      className="w-full rounded-lg border border-stone-300 py-2 px-3 font-mono text-xs text-stone-900 bg-white placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                    />
                  </div>

                  {/* Mô tả chi tiết & yêu cầu kỹ thuật */}
                  <div className="md:col-span-4">
                    <label htmlFor={`item-notes-${it.id}`} className="block text-xs font-medium text-stone-700 mb-1">
                      Mô tả chi tiết &amp; yêu cầu phụ kiện xưởng <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      id={`item-notes-${it.id}`}
                      rows={2}
                      required
                      value={it.technicalNotes}
                      onChange={(e) => handleItemChange(it.id, 'technicalNotes', e.target.value)}
                      placeholder="VD: Cánh kính viền nhôm đen, bản lề giảm chấn Hafele, đèn LED cảm ứng âm tủ..."
                      className="w-full rounded-lg border border-stone-300 p-2.5 text-xs text-stone-900 bg-white placeholder:text-stone-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-900"
                    />
                  </div>

                  {/* Ảnh phác thảo & bản vẽ của món này */}
                  <div className="md:col-span-4 rounded-lg border border-stone-200 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between border-b border-stone-100 pb-1.5">
                      <span className="text-xs font-semibold text-stone-800">
                        Ảnh thiết kế &amp; bản vẽ phác thảo ({it.images.length})
                      </span>
                      <span className="text-[11px] text-stone-500">Món #{index + 1}</span>
                    </div>

                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 p-4 text-center hover:border-stone-400 hover:bg-stone-50 transition">
                      {it.uploading ? (
                        <div className="flex items-center gap-2 text-xs text-stone-600">
                          <RotateCw className="h-4 w-4 animate-spin text-stone-500" />
                          <span>Đang tải ảnh lên...</span>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs font-medium text-stone-800">
                            Nhấn để chọn ảnh hoặc kéo thả vào đây
                          </p>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            Định dạng JPG, PNG, WEBP tối đa 10MB
                          </p>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={it.uploading}
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            handleItemFileUpload(it.id, e.target.files);
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />
                    </label>

                    {it.images.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                        {it.images.map((img, imgIdx) => (
                          <div
                            key={img.id}
                            className="group relative aspect-square rounded-md border border-stone-200 bg-stone-100 overflow-hidden"
                          >
                            <img
                              src={img.imageUrl}
                              alt={`Bản vẽ ${imgIdx + 1}`}
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewImageModal(img.imageUrl)}
                                className="p-1 rounded bg-white text-stone-800 hover:text-stone-900"
                                title="Xem lớn"
                              >
                                <Maximize2 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveItemImage(it.id, img.id)}
                                className="p-1 rounded bg-rose-600 text-white hover:bg-rose-700"
                                title="Xóa"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddItem}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-stone-300 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm sản phẩm đặt đóng tiếp theo</span>
          </button>
        </section>

        {/* ── 4. TỔNG KẾT & GỬI ───────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <div>
            <span className="text-xs text-stone-500 block">Tổng kinh phí dự kiến ({items.length} món):</span>
            <span className="font-mono text-xl font-bold text-stone-900">
              {formatVND(totalEstimatedAmount)}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/sale/requests')}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition"
            >
              Hủy bỏ
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-5 py-2 text-xs font-semibold text-white hover:bg-amber-950 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{isEditMode ? 'Kiểm tra & Cập nhật yêu cầu' : 'Kiểm tra & Gửi yêu cầu thiết kế'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* ── MODAL PHÓNG TO ẢNH ─────────────────────────────────── */}
      {previewImageModal && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewImageModal(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl bg-stone-900 p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-800 px-3 py-2 text-white">
              <span className="text-xs font-medium">Bản vẽ phác thảo</span>
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                className="rounded p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[80vh] items-center justify-center p-2">
              <img
                src={previewImageModal}
                alt="Chi tiết bản vẽ"
                className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL TÓM TẮT HỒ SƠ ─────────────────────────────────── */}
      {summaryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl border border-stone-200 my-8">
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 bg-stone-50">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Kiểm tra hồ sơ yêu cầu đặt đóng nội thất
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Đối chiếu thông số đo đạc và bản vẽ trước khi chuyển tiếp Chủ xưởng thẩm định
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryModalOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 text-xs text-stone-700 space-y-4">
              {/* Khách hàng */}
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-3.5 space-y-2">
                <span className="font-semibold text-stone-800 block border-b border-stone-200 pb-1">
                  Thông tin khách hàng &amp; tiến độ
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <p><span className="text-stone-500">Tên đơn hàng: </span><strong className="text-stone-900">{customerInfo.title || 'Đặt đóng nội thất theo yêu cầu'}</strong></p>
                  <p><span className="text-stone-500">Khách hàng: </span><strong className="text-stone-900">{customerInfo.contactName}</strong></p>
                  <p><span className="text-stone-500">Số điện thoại: </span><strong className="font-mono text-stone-900">{customerInfo.contactPhone}</strong></p>
                  <p><span className="text-stone-500">Email: </span><span>{customerInfo.contactEmail || '---'}</span></p>
                  <p className="sm:col-span-2"><span className="text-stone-500">Địa chỉ: </span><span>{customerInfo.deliveryAddress || '---'}</span></p>
                  <p><span className="text-stone-500">Hẹn ngày hoàn thiện: </span><strong className="font-mono text-stone-900">{customerInfo.expectedDate ? formatDateVN(new Date(customerInfo.expectedDate)) : 'Theo tiến độ xưởng'}</strong></p>
                </div>
              </div>

              {/* Bảng sản phẩm */}
              <div>
                <span className="font-semibold text-stone-800 block mb-2">
                  Danh mục sản phẩm đặt đóng ({items.length} món)
                </span>
                <div className="rounded-lg border border-stone-200 overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 text-stone-700 border-b border-stone-200 font-semibold">
                      <tr>
                        <th className="p-2.5 text-center w-8">#</th>
                        <th className="p-2.5">Tên món &amp; Bản vẽ</th>
                        <th className="p-2.5">Kích thước (cm)</th>
                        <th className="p-2.5 text-center">SL</th>
                        <th className="p-2.5 text-right">Đơn giá</th>
                        <th className="p-2.5 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {items.map((it, idx) => {
                        const dim = [it.lengthCm, it.widthCm, it.heightCm].filter(Boolean).join(' x ');
                        const unitPrice = Number(it.unitPrice) || 0;
                        const qty = Number(it.quantity) || 1;
                        return (
                          <tr key={it.id} className="hover:bg-stone-50">
                            <td className="p-2.5 text-center text-stone-400 font-mono align-top">{idx + 1}</td>
                            <td className="p-2.5 align-top">
                              <p className="font-medium text-stone-900">{it.itemName}</p>
                              {it.technicalNotes && (
                                <p className="text-[11px] text-stone-500 italic mt-0.5 max-w-xs truncate">
                                  {it.technicalNotes}
                                </p>
                              )}
                              {it.images && it.images.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {it.images.map((img, iIdx) => (
                                    <img
                                      key={img.id || iIdx}
                                      src={img.imageUrl}
                                      alt="Bản vẽ"
                                      className="h-9 w-9 object-cover rounded border border-stone-200"
                                    />
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 font-mono align-top text-stone-700">
                              {dim ? `${dim} cm` : '---'}
                            </td>
                            <td className="p-2.5 text-center align-top">{qty}</td>
                            <td className="p-2.5 text-right align-top font-mono text-stone-600">{formatVND(unitPrice)}</td>
                            <td className="p-2.5 text-right font-semibold font-mono text-stone-900 align-top">
                              {formatVND(unitPrice * qty)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="border-t border-stone-200 bg-stone-50 font-semibold">
                      <tr>
                        <td colSpan="5" className="p-2.5 text-right text-stone-600">Tổng kinh phí dự kiến:</td>
                        <td className="p-2.5 text-right font-bold text-stone-900 font-mono">
                          {formatVND(totalEstimatedAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-stone-200 bg-stone-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setSummaryModalOpen(false)}
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100 transition"
              >
                Chỉnh sửa lại
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-50 transition"
              >
                {submitting ? (
                  <>
                    <RotateCw className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    <span>Đang gửi...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{isEditMode ? 'Xác nhận cập nhật yêu cầu' : 'Xác nhận gửi Chủ xưởng'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreateOrderRequestPage;
