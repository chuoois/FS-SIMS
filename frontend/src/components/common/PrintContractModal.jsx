// =========================================================
// PrintContractModal.jsx
// Mẫu in Hợp Đồng Mua Bán Nội Thất chuẩn khổ giấy A4
// Có Quốc hiệu & Tiêu ngữ chuẩn trang trọng
// Sử dụng Iframe in độc lập: TUYỆT ĐỐI KHÔNG in dính danh sách hợp đồng hay bất kỳ bảng nào của trang web
// Hai bên Đại diện Bên A và Bên B chia 2 cột song song (trái - phải)
// Có khoảng trống ký tay rộng rãi (90px) để ký bút mực
// =========================================================

import { Printer, X } from 'lucide-react';

const formatVND = (amount) => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount || 0);
};

const formatContractDate = (rawDate) => {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  const d = String(parsed.getDate()).padStart(2, '0');
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const y = parsed.getFullYear();
  return `${d}/${m}/${y}`;
};

export const PrintContractModal = ({ isOpen, onClose, contract }) => {
  if (!isOpen || !contract) return null;

  const createdDate = contract.createdAt ? new Date(contract.createdAt) : new Date();
  const day = String(createdDate.getDate()).padStart(2, '0');
  const month = String(createdDate.getMonth() + 1).padStart(2, '0');
  const year = createdDate.getFullYear();
  const isCustomOrder = String(contract.contractType || '').toUpperCase() === 'CUSTOM';
  const formattedDeliveryDate = formatContractDate(contract.deliveryDate);

  // In qua iframe độc lập: Đảm bảo 100% chỉ in duy nhất văn bản hợp đồng
  const handlePrint = () => {
    const printEl = document.getElementById('printable-contract');
    if (!printEl) {
      window.print();
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    iframe.style.zIndex = '-9999';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>Hop_Dong_${contract.contractCode || 'Mua_Ban'}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 15mm 15mm 15mm 15mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
              letter-spacing: normal !important;
            }
            html, body {
              font-family: 'Times New Roman', Times, serif !important;
              font-size: 13px;
              line-height: 1.5;
              color: #000;
              background: #fff;
              margin: 0;
              padding: 0;
              text-rendering: optimizeLegibility;
              -webkit-font-smoothing: antialiased;
              -moz-osx-font-smoothing: grayscale;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .text-left { text-align: left; }
            .font-bold { font-weight: bold; }
            .uppercase { text-transform: uppercase; }
            .italic { font-style: italic; }
            .underline { text-decoration: underline; text-underline-offset: 3px; }
            .divider { width: 140px; margin: 4px auto 8px auto; border-bottom: 1px solid #000; }
            .tracking-wider, .tracking-wide { letter-spacing: normal !important; }
            table.data-table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 10px; font-family: 'Times New Roman', Times, serif; }
            table.data-table th, table.data-table td { border: 1px solid #222; padding: 6px 8px; font-size: 12px; }
            table.data-table th { background-color: #f2f2f2; font-weight: bold; }
            table.layout-table { width: 100%; border-collapse: collapse; border: none; margin-bottom: 12px; font-family: 'Times New Roman', Times, serif; }
            table.layout-table td { border: none; padding: 0; vertical-align: top; }
            table.signature-table { width: 100%; border-collapse: collapse; border: none; margin-top: 22px; margin-bottom: 10px; font-family: 'Times New Roman', Times, serif; }
            table.signature-table td { border: none; padding: 0 10px; text-align: center; vertical-align: top; width: 50%; }
            .sign-space { height: 90px; min-height: 90px; }
            .clause-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 10px; }
            .clause-block p { margin: 2px 0; text-align: justify; }
            .signature-section { break-inside: avoid; page-break-inside: avoid; }
          </style>
        </head>
        <body>
          ${printEl.innerHTML}
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }, 250);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-contract-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm print:hidden"
    >
      <div className="relative my-8 w-full max-w-4xl rounded-2xl bg-white shadow-2xl">
        {/* Header điều khiển màn hình */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-stone-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h3 id="print-contract-modal-title" className="text-base font-bold">
                Xem Trước & In Hợp Đồng Bản Giấy (A4)
              </h3>
              <p className="text-xs text-stone-400">
                Chỉ in duy nhất tờ hợp đồng A4 — Bên A và Bên B chia 2 cột có chỗ ký tay bút mực
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-bold text-white shadow transition hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Printer className="h-4 w-4" />
              In hợp đồng / Lưu file PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bản xem trước hợp đồng"
              className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* NỘI DUNG VĂN BẢN HỢP ĐỒNG (CHUẨN TRANG IN A4) */}
        <div className="max-h-[80vh] overflow-y-auto p-4 bg-stone-100/50">
          <div
            id="printable-contract"
            className="mx-auto max-w-3xl p-10 text-stone-900 bg-white shadow-sm border border-stone-200 text-xs"
            style={{
              fontFamily: '"Times New Roman", Times, serif',
              minHeight: '297mm',
              lineHeight: '1.5',
              textRendering: 'optimizeLegibility',
              letterSpacing: 'normal',
            }}
          >
            {/* Quốc hiệu & Tiêu ngữ */}
            <div className="text-center">
              <h2 className="text-sm font-bold uppercase" style={{ letterSpacing: '0px' }}>
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </h2>
              <p className="text-xs font-semibold underline underline-offset-4" style={{ letterSpacing: '0px' }}>
                Độc lập - Tự do - Hạnh phúc
              </p>
              <div className="divider mx-auto my-1.5 w-32 border-b border-stone-800"></div>
              <p className="mt-1 text-xs italic text-stone-600">
                Hà Nội, ngày {day} tháng {month} năm {year}
              </p>
            </div>

            {/* Tiêu đề Hợp đồng */}
            <div className="my-5 text-center">
              <h1 className="text-xl font-bold uppercase text-stone-950" style={{ letterSpacing: '0px' }}>
                {isCustomOrder ? 'HỢP ĐỒNG GIA CÔNG & MUA BÁN NỘI THẤT' : 'HỢP ĐỒNG MUA BÁN NỘI THẤT'}
              </h1>
              <p className="mt-1 text-xs font-bold text-stone-800">
                Số: <span className="font-mono">{contract.contractCode}</span>
              </p>
              <p className="mt-0.5 text-[11px] italic text-stone-600" style={{ fontSize: '11px', fontStyle: 'italic' }}>
                ({isCustomOrder ? 'Đơn hàng đặt đóng theo thiết kế riêng' : 'Đơn hàng mua sắm nội thất tiêu chuẩn'})
              </p>
            </div>

            {/* Căn cứ pháp lý */}
            <div className="mb-3 text-[11px] italic text-stone-700 leading-relaxed" style={{ fontSize: '11.5px', fontStyle: 'italic', marginBottom: '10px' }}>
              <p style={{ margin: '1px 0' }}>- Căn cứ Bộ luật Dân sự nước Cộng hòa Xã hội Chủ nghĩa Việt Nam năm 2015;</p>
              <p style={{ margin: '1px 0' }}>- Căn cứ Luật Thương mại năm 2005 và các văn bản quy phạm pháp luật liên quan;</p>
              <p style={{ margin: '1px 0' }}>- Căn cứ nhu cầu mua sắm của Bên Mua và khả năng cung ứng của Bên Bán, hai bên thống nhất ký kết hợp đồng với các điều khoản sau:</p>
            </div>

            {/* Thông tin Hai Bên Mua & Bán (Chia 2 cột song song bằng Table) */}
            <table className="layout-table w-full mb-4 border-collapse" style={{ width: '100%', border: 'none', borderCollapse: 'collapse', marginBottom: '14px' }}>
              <tbody>
                <tr style={{ border: 'none' }}>
                  <td style={{ width: '50%', border: 'none', verticalAlign: 'top', paddingRight: '12px' }}>
                    <div style={{ borderLeft: '2px solid #222', paddingLeft: '10px' }}>
                      <p className="font-bold uppercase text-stone-950 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                        BÊN BÁN (BÊN A)
                      </p>
                      <p style={{ margin: '2px 0' }}>Đơn vị: <strong>Cửa Hàng Nội Thất Mỹ Nghệ FS-SIMPS</strong></p>
                      <p style={{ margin: '2px 0' }}>Địa chỉ: Chợ Bương, xã Cấn Hữu, huyện Quốc Oai, TP. Hà Nội</p>
                      <p style={{ margin: '2px 0' }}>Hotline: 0900 000 001 — Email: contact@gocnha.vn</p>
                      <p style={{ margin: '2px 0' }}>Đại diện: <strong>{contract.signerName || 'Nhân viên bán hàng'}</strong></p>
                    </div>
                  </td>

                  <td style={{ width: '50%', border: 'none', verticalAlign: 'top', paddingLeft: '12px' }}>
                    <div style={{ borderLeft: '2px solid #222', paddingLeft: '10px' }}>
                      <p className="font-bold uppercase text-stone-950 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                        BÊN MUA (BÊN B)
                      </p>
                      <p style={{ margin: '2px 0' }}>Khách hàng: <strong>{contract.customerName}</strong></p>
                      <p style={{ margin: '2px 0' }}>Số điện thoại: <strong>{contract.customerPhone}</strong></p>
                      <p style={{ margin: '2px 0' }}>Địa chỉ nhận hàng: <strong>{contract.customerAddress || 'Nhận trực tiếp tại showroom/cửa hàng'}</strong></p>
                      <p style={{ margin: '2px 0' }}>Địa điểm lập: {contract.signedPlace || 'Cửa hàng Xưởng Góc Nhà'}</p>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* ĐIỀU 1: DANH MỤC HÀNG HÓA VÀ GIÁ TRỊ HỢP ĐỒNG */}
            <div className="mb-4">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 1: DANH MỤC HÀNG HÓA VÀ GIÁ TRỊ HỢP ĐỒNG
              </p>
              <table className="data-table w-full border-collapse border border-stone-800 text-xs" style={{ width: '100%', borderCollapse: 'collapse', marginTop: '8px', marginBottom: '10px' }}>
                <thead>
                  <tr className="bg-stone-100 font-bold text-center border-b border-stone-800" style={{ backgroundColor: '#f2f2f2' }}>
                    <th className="border border-stone-800 px-2 py-1.5 w-10" style={{ border: '1px solid #222', padding: '6px 8px' }}>STT</th>
                    <th className="border border-stone-800 px-2 py-1.5 w-24" style={{ border: '1px solid #222', padding: '6px 8px' }}>Mã SP</th>
                    <th className="border border-stone-800 px-3 py-1.5 text-left" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'left' }}>Tên sản phẩm / Quy cách</th>
                    <th className="border border-stone-800 px-2 py-1.5 w-16 text-center" style={{ border: '1px solid #222', padding: '6px 8px' }}>ĐVT</th>
                    <th className="border border-stone-800 px-2 py-1.5 w-16 text-center" style={{ border: '1px solid #222', padding: '6px 8px' }}>SL</th>
                    <th className="border border-stone-800 px-3 py-1.5 text-right w-28" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right' }}>Đơn giá</th>
                    <th className="border border-stone-800 px-3 py-1.5 text-right w-32" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right' }}>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {(contract.items || []).map((item, idx) => (
                    <tr key={item.contractItemId || idx} className="border-b border-stone-400">
                      <td className="border border-stone-800 px-2 py-1.5 text-center" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'center' }}>{idx + 1}</td>
                      <td className="border border-stone-800 px-2 py-1.5 text-center font-mono font-medium" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'center' }}>
                        {item.productCode || '---'}
                      </td>
                      <td className="border border-stone-800 px-3 py-1.5 font-medium" style={{ border: '1px solid #222', padding: '6px 8px' }}>
                        {item.productName}
                        {item.description && (
                          <span className="block text-[10px] italic text-stone-600" style={{ display: 'block', fontSize: '10px', fontStyle: 'italic', color: '#666' }}>
                            ({item.description})
                          </span>
                        )}
                      </td>
                      <td className="border border-stone-800 px-2 py-1.5 text-center" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'center' }}>Cái</td>
                      <td className="border border-stone-800 px-2 py-1.5 text-center font-bold" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'center', fontWeight: 'bold' }}>
                        {item.quantity}
                      </td>
                      <td className="border border-stone-800 px-3 py-1.5 text-right" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right' }}>
                        {formatVND(item.unitPrice)}
                      </td>
                      <td className="border border-stone-800 px-3 py-1.5 text-right font-bold" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                        {formatVND(item.totalPrice)}
                      </td>
                    </tr>
                  ))}
                  {/* Dòng Tổng cộng */}
                  <tr className="border-t-2 border-stone-800 font-bold bg-stone-50" style={{ backgroundColor: '#f9f9f9', fontWeight: 'bold' }}>
                    <td colSpan={6} className="border border-stone-800 px-3 py-1.5 text-right uppercase" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right', textTransform: 'uppercase' }}>
                      Tổng giá trị hợp đồng:
                    </td>
                    <td className="border border-stone-800 px-3 py-1.5 text-right text-xs font-bold" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                      {formatVND(contract.totalAmount)}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="border border-stone-800 px-3 py-1.5 text-right text-stone-700" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right' }}>
                      Số tiền đặt cọc đã thanh toán:
                    </td>
                    <td className="border border-stone-800 px-3 py-1.5 text-right font-bold" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                      {formatVND(contract.depositAmount)}
                    </td>
                  </tr>
                  <tr className="font-bold" style={{ fontWeight: 'bold' }}>
                    <td colSpan={6} className="border border-stone-800 px-3 py-1.5 text-right uppercase text-stone-900" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right', textTransform: 'uppercase' }}>
                      Số tiền còn lại cần thanh toán khi nhận hàng:
                    </td>
                    <td className="border border-stone-800 px-3 py-1.5 text-right text-xs font-bold text-stone-900" style={{ border: '1px solid #222', padding: '6px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                      {formatVND(contract.remainingAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-1.5 text-[11px] italic text-stone-600" style={{ fontSize: '11px', fontStyle: 'italic', color: '#555', marginTop: '6px' }}>
                * Ghi chú quy cách: Kích thước đồ gỗ thủ công có dung sai kỹ thuật cho phép ±2–5mm; vân gỗ và sắc độ hoàn thiện có độ biến thiên tự nhiên theo từng lô phôi gỗ. Giá trị trên đã bao gồm công lắp đặt hoàn thiện tiêu chuẩn tại địa điểm bàn giao (nếu có).
              </p>
            </div>

            {/* ĐIỀU 2: PHƯƠNG THỨC VÀ TIẾN ĐỘ THANH TOÁN */}
            <div className="clause-block mb-3.5 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 2: PHƯƠNG THỨC VÀ TIẾN ĐỘ THANH TOÁN
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Đợt 1 (Tiền đặt cọc):</strong> Ngay sau khi ký kết hợp đồng này, Bên B thanh toán cho Bên A số tiền đặt cọc là <strong>{formatVND(contract.depositAmount)}</strong> để xác nhận đơn hàng và giữ hàng / triển khai sản xuất.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Đợt 2 (Tất toán bàn giao):</strong> Số tiền còn lại <strong>{formatVND(contract.remainingAmount)}</strong> sẽ được Bên B thanh toán đủ cho Bên A ngay khi hai bên kiểm tra, nghiệm thu xong sản phẩm tại địa điểm bàn giao.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Hình thức thanh toán:</strong> Thanh toán bằng tiền mặt tại quầy/khi nhận hàng (có phiếu thu hợp lệ) hoặc chuyển khoản ngân hàng vào tài khoản chính thức của Bên A (nội dung chuyển khoản ghi rõ mã hợp đồng <strong>{contract.contractCode}</strong>).
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Chậm thanh toán:</strong> Trường hợp Bên B chậm thanh toán phần còn lại quá 07 (bảy) ngày kể từ ngày nghiệm thu hoàn tất mà không có văn bản gia hạn được Bên A chấp thuận, Bên A có quyền tạm thu hồi hoặc giữ quyền sở hữu hàng hóa cho đến khi Bên B hoàn tất nghĩa vụ tài chính.
              </p>
            </div>

            {/* ĐIỀU 3: THỜI GIAN, ĐỊA ĐIỂM GIAO NHẬN VÀ NGHIỆM THU */}
            <div className="clause-block mb-3.5 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 3: THỜI GIAN, ĐỊA ĐIỂM GIAO NHẬN VÀ NGHIỆM THU
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Thời gian giao hàng dự kiến:</strong> {formattedDeliveryDate ? `Ngày ${formattedDeliveryDate}` : 'Theo thông báo tiến độ hoàn thiện của xưởng và thỏa thuận giữa hai bên'}. Bên A có trách nhiệm thông báo trước cho Bên B tối thiểu 24 giờ trước khi vận chuyển.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Địa điểm bàn giao:</strong> {contract.customerAddress || 'Tại quầy / showroom Cửa Hàng Nội Thất Góc Nhà'}. Bên B đảm bảo lối vận chuyển, thang máy (nếu có) và mặt bằng lắp đặt thông thoáng tại thời điểm giao hàng.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Nghiệm thu sản phẩm:</strong> Tại thời điểm bàn giao, hai bên cùng kiểm tra số lượng, kích thước, chất liệu gỗ, màu sơn, phụ kiện (bản lề, ray trượt, tay nắm) và độ ổn định kết cấu. Mọi khiếu nại về trầy xước ngoại quan hoặc thiếu chi tiết cần được lập biên bản ghi nhận ngay lúc nhận hàng.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Lưu kho theo yêu cầu Bên B:</strong> Khi sản phẩm đã hoàn thiện và sẵn sàng giao nhưng Bên B chưa thể tiếp nhận, Bên A hỗ trợ lưu kho miễn phí tối đa 15 (mười lăm) ngày; quá thời hạn này hai bên sẽ thống nhất phương án giao hàng hoặc phụ phí bảo quản phát sinh.
              </p>
            </div>

            {/* ĐIỀU 4: CHẤT LƯỢNG, BẢO HÀNH VÀ CÁC TRƯỜNG HỢP MIỄN TRỪ */}
            <div className="clause-block mb-3.5 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 4: CHẤT LƯỢNG, BẢO HÀNH VÀ MIỄN TRỪ BẢO HÀNH
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Cam kết chất lượng & Thời hạn bảo hành:</strong> Toàn bộ sản phẩm bàn giao mới 100%, đúng chủng loại gỗ và quy cách đã chốt; được <strong>bảo hành kỹ thuật 12 (mười hai) tháng</strong> kể từ ngày ký biên bản bàn giao đối với các lỗi do sản xuất (cong vênh, nứt toác vượt dung sai kỹ thuật, lỏng mộng ghép, lỗi lắp đặt phụ kiện từ Bên A).
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Quy trình bảo hành:</strong> Khi có yêu cầu bảo hành kèm hình ảnh/video mô tả lỗi thực tế, Bên A có trách nhiệm phản hồi và cử kỹ thuật viên kiểm tra, khắc phục trong vòng 03 – 05 ngày làm việc.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Các trường hợp không thuộc phạm vi bảo hành miễn phí:</strong> Hư hỏng do thiên tai, hỏa hoạn, ngập nước hoặc môi trường ẩm ướt kéo dài; va đập mạnh, trầy xước trong quá trình sử dụng; đặt sản phẩm gần nguồn nhiệt cao/ánh nắng trực tiếp gay gắt; tự ý tháo dỡ, thay đổi kết cấu bởi bên thứ ba; hoặc sử dụng quá tải trọng khuyến nghị. Bên A vẫn hỗ trợ sửa chữa tính phí vật tư ưu đãi theo thực tế.
              </p>
            </div>

            {/* ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA CÁC BÊN */}
            <div className="clause-block mb-3.5 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA CÁC BÊN
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Trách nhiệm của Bên A:</strong> Gia công và cung cấp đúng sản phẩm theo Điều 1 và bản vẽ/mẫu đã thống nhất; chịu hoàn toàn rủi ro mất mát, hư hỏng hàng hóa trong quá trình vận chuyển trước khi bàn giao thành công cho Bên B; bảo mật thông tin cá nhân và địa chỉ của Bên B.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Trách nhiệm của Bên B:</strong> Cung cấp chính xác thông tin người nhận, địa chỉ giao hàng và số đo hiện trạng (nếu có); phối hợp kiểm tra hàng hóa và thanh toán đầy đủ, đúng hạn theo Điều 2; sử dụng và bảo quản sản phẩm theo đúng khuyến cáo kỹ thuật đối với đồ gỗ nội thất.
              </p>
            </div>

            {/* ĐIỀU 6: SỬA ĐỔI, HỦY HỢP ĐỒNG VÀ PHẠT VI PHẠM */}
            <div className="clause-block mb-3.5 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 6: SỬA ĐỔI, HỦY HỢP ĐỒNG VÀ BỒI THƯỜNG VI PHẠM
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Thay đổi thông số sau khi ký:</strong> Mọi yêu cầu điều chỉnh về kích thước, chất liệu hoặc màu sắc sau khi ký hợp đồng chỉ được xem xét trước khi xưởng bước vào công đoạn hoàn thiện và phải được xác nhận bằng phụ lục/văn bản bổ sung kèm chi phí chênh lệch (nếu có).
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Trường hợp Bên B đơn phương hủy hợp đồng:</strong> Nếu Bên B tự ý hủy bỏ đơn hàng mà không phải do lỗi của Bên A sau khi hợp đồng đã ký kết, Bên B mất toàn bộ số tiền đã đặt cọc để bù đắp chi phí giữ hàng, phôi vật tư và nhân công đã triển khai.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Trường hợp Bên A vi phạm tiến độ:</strong> Nếu Bên A giao hàng chậm quá 15 (mười lăm) ngày so với thời gian dự kiến (trừ sự kiện bất khả kháng hoặc do Bên B xin lùi lịch) mà không được Bên B đồng ý gia hạn, Bên B có quyền chấm dứt hợp đồng và Bên A phải hoàn trả 100% số tiền đặt cọc đã nhận.
              </p>
            </div>

            {/* ĐIỀU 7: BẤT KHẢ KHÁNG VÀ GIẢI QUYẾT TRANH CHẤP */}
            <div className="clause-block mb-3.5 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 7: SỰ KIỆN BẤT KHẢ KHÁNG VÀ GIẢI QUYẾT TRANH CHẤP
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Sự kiện bất khả kháng:</strong> Thiên tai, bão lũ, hỏa hoạn, dịch bệnh, đứt gãy chuỗi cung ứng diện rộng hoặc lệnh hạn chế của cơ quan nhà nước có thẩm quyền dẫn đến việc không thể thực hiện đúng thời hạn sẽ không bị coi là vi phạm hợp đồng. Bên bị ảnh hưởng phải thông báo cho bên còn lại trong vòng 03 ngày làm việc để cùng thống nhất gia hạn tiến độ.
              </p>
              <p style={{ margin: '2px 0' }}>
                - <strong>Giải quyết tranh chấp:</strong> Mọi tranh chấp phát sinh từ hợp đồng này trước hết được giải quyết thông qua thương lượng, hòa giải trên tinh thần thiện chí. Trường hợp không thỏa thuận được trong vòng 30 ngày, một trong hai bên có quyền khởi kiện tại Tòa án nhân dân có thẩm quyền để giải quyết theo quy định của pháp luật Việt Nam.
              </p>
            </div>

            {/* ĐIỀU 8: THỎA THUẬN BỔ SUNG, HIỆU LỰC & CHỮ KÝ */}
            <div className="clause-block mb-2 leading-relaxed">
              <p className="font-bold uppercase text-stone-900 mb-1" style={{ fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                ĐIỀU 8: THỎA THUẬN KHÁC VÀ HIỆU LỰC HỢP ĐỒNG
              </p>
              {contract.terms && (
                <p style={{ margin: '2px 0' }}>
                  - <strong>Điều khoản thỏa thuận riêng:</strong> {contract.terms}
                </p>
              )}
              {contract.note && (
                <p style={{ margin: '2px 0' }}>
                  - <strong>Ghi chú kèm theo:</strong> {contract.note}
                </p>
              )}
              <p style={{ margin: '2px 0' }}>
                - Mọi thông báo liên quan đến hợp đồng này được gửi trực tiếp hoặc qua số điện thoại/địa chỉ của hai bên ghi ở phần đầu văn bản.
              </p>
              <p style={{ margin: '2px 0' }}>
                - Hợp đồng này có hiệu lực kể từ ngày hai bên ký kết, được lập thành <strong>02 (hai) bản</strong> chính có giá trị pháp lý như nhau, mỗi bên giữ <strong>01 (một) bản</strong> để đối chiếu và thực hiện.
              </p>
              <p style={{ margin: '2px 0' }}>
                - Hai bên đã đọc kỹ, hiểu rõ toàn bộ nội dung từ Điều 1 đến Điều 8 và tự nguyện ký tên xác nhận bằng bút mực dưới đây:
              </p>
            </div>

            {/* CHỮ KÝ HAI BÊN (BẢN GIẤY) - CHIA 2 CỘT RÕ RÀNG VÀ CÓ KHOẢNG TRỐNG KÝ TAY 90PX */}
            <div className="signature-section">
            <table
              className="signature-table w-full border-collapse"
              style={{
                width: '100%',
                border: 'none',
                borderCollapse: 'collapse',
                marginTop: '25px',
                marginBottom: '10px',
              }}
            >
              <tbody>
                <tr style={{ border: 'none' }}>
                  {/* Cột Bên A: Đại diện bên bán (Bên trái) */}
                  <td
                    style={{
                      width: '50%',
                      border: 'none',
                      textAlign: 'center',
                      verticalAlign: 'top',
                      padding: '0 15px',
                    }}
                  >
                    <p style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '0 0 4px 0', fontSize: '13px' }}>
                      ĐẠI DIỆN BÊN BÁN (BÊN A)
                    </p>
                    <p style={{ fontSize: '11px', fontStyle: 'italic', color: '#555', margin: '0' }}>
                      (Ký, ghi rõ họ tên bằng bút mực)
                    </p>
                    {/* Khoảng trống ký tay mực cao 90px */}
                    <div className="sign-space" style={{ height: '90px', minHeight: '90px' }}></div>

                  </td>

                  {/* Cột Bên B: Đại diện bên mua (Bên phải) */}
                  <td
                    style={{
                      width: '50%',
                      border: 'none',
                      textAlign: 'center',
                      verticalAlign: 'top',
                      padding: '0 15px',
                    }}
                  >
                    <p style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '0 0 4px 0', fontSize: '13px' }}>
                      ĐẠI DIỆN BÊN MUA (BÊN B)
                    </p>
                    <p style={{ fontSize: '11px', fontStyle: 'italic', color: '#555', margin: '0' }}>
                      (Ký, ghi rõ họ tên bằng bút mực)
                    </p>
                    {/* Khoảng trống ký tay mực cao 90px */}
                    <div className="sign-space" style={{ height: '90px', minHeight: '90px' }}></div>

                  </td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>
        </div>

        {/* Footer điều khiển màn hình */}
        <div className="flex items-center justify-end gap-3 border-t border-stone-200 bg-stone-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
          >
            Đóng lại
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-2 rounded-lg bg-amber-800 px-5 py-2 text-xs font-bold text-white shadow hover:bg-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-900"
          >
            <Printer className="h-4 w-4" />
            In hợp đồng bản giấy
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrintContractModal;
