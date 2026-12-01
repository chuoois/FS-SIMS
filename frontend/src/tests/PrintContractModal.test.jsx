import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrintContractModal } from '../components/common/PrintContractModal';

describe('PrintContractModal Component', () => {
  const sampleContract = {
    contractId: 10,
    contractCode: 'CON-20261201-0010',
    contractType: 'CUSTOM',
    customerName: 'Nguyễn Văn Minh',
    customerPhone: '0912345678',
    customerAddress: '123 Trần Duy Hưng, Cầu Giấy, Hà Nội',
    signedPlace: 'Cửa hàng Góc Nhà',
    signerName: 'Lê Thị Hoa',
    deliveryDate: '2026-12-20',
    totalAmount: 25000000,
    depositAmount: 7500000,
    remainingAmount: 17500000,
    terms: 'Giao lắp ngoài giờ hành chính theo lịch hẹn.',
    note: 'Kiểm tra kỹ bản lề giảm chấn trước khi bàn giao.',
    createdAt: '2026-12-01T09:00:00Z',
    items: [
      {
        contractItemId: 1,
        productCode: 'SP-CUST-01',
        productName: 'Tủ quần áo gỗ sồi 4 cánh',
        description: '200 x 60 x 240 cm - Sơn PU mờ',
        quantity: 1,
        unitPrice: 25000000,
        totalPrice: 25000000,
      },
    ],
  };

  it('does not render when closed or contract is missing', () => {
    const { container } = render(
      <PrintContractModal isOpen={false} onClose={vi.fn()} contract={sampleContract} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders full legal clauses (Điều 1 to Điều 8) with contract data for CUSTOM contract', () => {
    render(<PrintContractModal isOpen={true} onClose={vi.fn()} contract={sampleContract} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'HỢP ĐỒNG GIA CÔNG & MUA BÁN NỘI THẤT' })
    ).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 1: DANH MỤC HÀNG HÓA VÀ GIÁ TRỊ HỢP ĐỒNG/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 2: PHƯƠNG THỨC VÀ TIẾN ĐỘ THANH TOÁN/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 3: THỜI GIAN, ĐỊA ĐIỂM GIAO NHẬN VÀ NGHIỆM THU/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 4: CHẤT LƯỢNG, BẢO HÀNH VÀ MIỄN TRỪ BẢO HÀNH/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA CÁC BÊN/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 6: SỬA ĐỔI, HỦY HỢP ĐỒNG VÀ BỒI THƯỜNG VI PHẠM/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 7: SỰ KIỆN BẤT KHẢ KHÁNG VÀ GIẢI QUYẾT TRANH CHẤP/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐIỀU 8: THỎA THUẬN KHÁC VÀ HIỆU LỰC HỢP ĐỒNG/i)).toBeInTheDocument();
    expect(screen.getByText(/Ngày 20\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/Giao lắp ngoài giờ hành chính theo lịch hẹn\./)).toBeInTheDocument();
    expect(screen.getByText(/Kiểm tra kỹ bản lề giảm chấn trước khi bàn giao\./)).toBeInTheDocument();
  });

  it('renders standard contract heading for READY contract', () => {
    render(
      <PrintContractModal
        isOpen={true}
        onClose={vi.fn()}
        contract={{ ...sampleContract, contractType: 'READY' }}
      />
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'HỢP ĐỒNG MUA BÁN NỘI THẤT' })
    ).toBeInTheDocument();
  });
});
