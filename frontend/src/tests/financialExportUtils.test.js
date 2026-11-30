import { describe, it, expect, vi, afterEach } from 'vitest';
import { exportFinancialToExcel } from '../utils/financialExportUtils';

describe('financialExportUtils.exportFinancialToExcel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds CSV export without profit margin row', () => {
    let capturedCsv = '';
    const OriginalBlob = globalThis.Blob;

    vi.spyOn(globalThis, 'Blob').mockImplementation(function MockBlob(parts, options) {
      capturedCsv = Array.isArray(parts) ? parts.join('') : String(parts || '');
      return new OriginalBlob(parts, options);
    });
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-csv');
    URL.revokeObjectURL = vi.fn();

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      exportFinancialToExcel(
        {
          summary: {
            metrics: {
              totalRevenue: 150000000,
              paidRevenue: 100000000,
              receivableAmount: 50000000,
              totalCost: 60000000,
              grossProfit: 90000000,
              profitMargin: 60,
              ordersCount: 2,
              completedOrdersCount: 1,
              receiptsCount: 1,
            },
            revenueByOrderType: [],
          },
          orders: [],
          receipts: [],
        },
        '2026-12-01',
        '2026-12-01'
      );

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(capturedCsv).toContain('Lợi nhuận gộp ước tính,90000000');
      expect(capturedCsv).not.toContain('Tỷ suất lợi nhuận');
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
