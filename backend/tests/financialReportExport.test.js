jest.mock('../src/models/financialReportModel', () => ({
  getFinancialSummaryData: jest.fn(),
  getFinancialOrdersList: jest.fn(),
  getFinancialReceiptsList: jest.fn(),
  getFinancialExportData: jest.fn(),
}));

const financialReportModel = require('../src/models/financialReportModel');
const { exportFinancialReport } = require('../src/controllers/financialReportController');

function createMockResponse() {
  const res = {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader: jest.fn((key, value) => {
      res.headers[key] = value;
    }),
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    send: jest.fn((payload) => {
      res.body = payload;
      return res;
    }),
    json: jest.fn((payload) => {
      res.body = payload;
      return res;
    }),
  };
  return res;
}

describe('financialReportController.exportFinancialReport CSV', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('exports CSV without profit margin line', async () => {
    financialReportModel.getFinancialExportData.mockResolvedValue({
      summary: {
        startDate: '2026-12-01',
        endDate: '2026-12-01',
        totalRevenue: 150000000,
        paidRevenue: 100000000,
        totalCost: 60000000,
        ordersCount: 2,
        completedOrdersCount: 1,
        receiptsCount: 1,
        revenueByOrderType: [],
        timeline: [],
        topProducts: [],
      },
      orders: [],
      receipts: [],
    });

    const req = {
      query: {
        startDate: '2026-12-01',
        endDate: '2026-12-01',
        format: 'csv',
      },
    };
    const res = createMockResponse();

    await exportFinancialReport(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(typeof res.body).toBe('string');
    expect(res.body).toContain('Lợi nhuận gộp ước tính,90000000');
    expect(res.body).not.toContain('Tỷ suất lợi nhuận gộp');
    expect(res.body).not.toContain('Tỷ suất lợi nhuận');
  });
});
