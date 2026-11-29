import { OwnerLayout } from "../../components/layouts/dashboard-layout/DashboardLayout";
import { ProtectedRoute } from "../../components/auth/ProtectedRoute";
import { ROLES } from "../../constants/roles";
import { ManageStaffAccountsPage } from "../../pages/owner-pages/ManageStaffAccountsPage";
import { ManageSuppliersPage } from "../../pages/owner-pages/ManageSuppliersPage";
import { ManageProductsPage } from "../../pages/owner-pages/ManageProductsPage";
import { ManageCategoriesPage } from "../../pages/owner-pages/ManageCategoriesPage";
import { ManageMaterialsPage } from "../../pages/owner-pages/ManageMaterialsPage";
import { ManagePurchaseReceiptsPage } from "../../pages/owner-pages/ManagePurchaseReceiptsPage";
import { ManageMaterialExportPage } from "../../pages/owner-pages/ManageMaterialExportPage";
import { ManageProductionOrdersPage } from "../../pages/owner-pages/ManageProductionOrdersPage";
import { ManageOrdersPage } from "../../pages/owner-pages/ManageOrdersPage";
import { ManageFinancialReportsPage } from "../../pages/owner-pages/ManageFinancialReportsPage";
import { ManageCustomerRequestsPage } from "../../pages/owner-pages/ManageCustomerRequestsPage";

export const OwnerRouter = {
  path: "/owner",
  // Guard: phải đăng nhập VÀ có role OWNER
  element: <ProtectedRoute roles={[ROLES.OWNER]} redirectTo="/staff/login" />,
  children: [
    {
      element: <OwnerLayout />,
      children: [
        {
          index: true,
          element: (
            <div className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-stone-900">Tổng quan Chủ xưởng (Owner)</h2>
              <p className="mt-2 text-sm text-stone-600">
                Theo dõi toàn bộ hoạt động kinh doanh, tiến độ sản xuất, doanh thu và nhân sự của xưởng Góc Nhà.
              </p>
            </div>
          ),
        },
        {
          path: "accounts",
          element: <ManageStaffAccountsPage />,
        },
        {
          path: "suppliers",
          element: <ManageSuppliersPage />,
        },
        {
          path: "products",
          element: <ManageProductsPage />,
        },
        {
          path: "categories",
          element: <ManageCategoriesPage />,
        },
        {
          path: "materials",
          element: <ManageMaterialsPage />,
        },
        {
          path: "purchase-receipts",
          element: <ManagePurchaseReceiptsPage />,
        },
        {
          path: "material-exports",
          element: <ManageMaterialExportPage />,
        },
        {
          path: "production-orders",
          element: <ManageProductionOrdersPage />,
        },
        {
          path: "orders",
          element: <ManageOrdersPage />,
        },
        {
          path: "requests",
          element: <ManageOrdersPage defaultTab="REQUESTS" />,
        },
        {
          path: "financial-reports",
          element: <ManageFinancialReportsPage />,
        },
        {
          path: "customer-requests",
          element: <ManageCustomerRequestsPage />,
        },
        {
          path: "analytics",
          element: <ManageFinancialReportsPage />,
        },
      ],
    },
  ],
};
