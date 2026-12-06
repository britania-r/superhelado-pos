// src/router/AppRouter.tsx

import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { PosPage } from '../features/pos/PosPage';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';
import { MainLayout } from '../components/layout/MainLayout';
import { CategoryManagementPage } from '../features/management/categories/CategoryManagementPage';
import { StoreManagementPage } from '../features/management/stores/StoreManagementPage';
import { CityManagementPage } from '../features/management/cities/CityManagementPage';
import { ProductManagementPage } from '../features/management/products/ProductManagementPage';
import { ProductDetailPage } from '../features/management/products/ProductDetailPage';
import { UserManagementPage } from '../features/management/users/UserManagementPage';
import { PaymentMethodManagementPage } from '../features/management/payment-methods/PaymentMethodManagementPage';
import { WarehouseManagementPage } from '../features/inventory/warehouses/WarehouseManagementPage';
import { WarehouseHomePage } from '../features/warehouse/WarehouseHomePage';
import { StockPage } from '../features/inventory/stock/StockPage';
import { EntryListPage } from '../features/inventory/entries/EntryListPage';
import { EntryFormPage } from '../features/inventory/entries/EntryFormPage';
import { EntryDetailPage } from '../features/inventory/entries/EntryDetailPage';
import { AdjustmentListPage } from '../features/inventory/adjustments/AdjustmentListPage';
import { AdjustmentFormPage } from '../features/inventory/adjustments/AdjustmentFormPage';
import { AdjustmentDetailPage } from '../features/inventory/adjustments/AdjustmentDetailPage';
import { TransferListPage } from '../features/inventory/transfers/TransferListPage';
import { TransferFormPage } from '../features/inventory/transfers/TransferFormPage';
import { TransferDetailPage } from '../features/inventory/transfers/TransferDetailPage';
import { SaleManagementPage } from '../features/sales/SaleManagementPage';
import { SaleDetailPage } from '../features/sales/SaleDetailPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { DailyCashPage } from '../features/reports/DailyCashPage';
import { NotFoundPage } from '../features/errors/NotFoundPage';
import { ACCESS } from '../lib/roles';

export const AppRouter = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            {/* Punto de venta, ventas y caja: admin y vendedor */}
            <Route element={<RoleRoute allow={ACCESS.sales} />}>
              <Route path="/" element={<PosPage />} />
              <Route path="/sales" element={<SaleManagementPage />} />
              <Route path="/sales/:saleId" element={<SaleDetailPage />} />
              <Route path="/cash-daily" element={<DailyCashPage />} />
            </Route>

            {/* Panel del almacenero */}
            <Route element={<RoleRoute allow={ACCESS.warehouse} />}>
              <Route path="/warehouse" element={<WarehouseHomePage />} />
            </Route>

            {/* Reportes, gestión e inventario: solo admin */}
            <Route element={<RoleRoute allow={ACCESS.admin} />}>
              <Route path="/reports" element={<ReportsPage />} />

              <Route path="/management/products" element={<ProductManagementPage />} />
              <Route path="/management/products/:productId" element={<ProductDetailPage />} />
              <Route path="/management/categories" element={<CategoryManagementPage />} />
              <Route path="/management/stores" element={<StoreManagementPage />} />
              <Route path="/management/cities" element={<CityManagementPage />} />
              <Route path="/management/users" element={<UserManagementPage />} />
              <Route path="/management/payment-methods" element={<PaymentMethodManagementPage />} />

              <Route path="/inventory/warehouses" element={<WarehouseManagementPage />} />
              <Route path="/inventory/stock" element={<StockPage />} />
              <Route path="/inventory/entries" element={<EntryListPage />} />
              <Route path="/inventory/entries/new" element={<EntryFormPage />} />
              <Route path="/inventory/entries/:entryId" element={<EntryDetailPage />} />
              <Route path="/inventory/adjustments" element={<AdjustmentListPage />} />
              <Route path="/inventory/adjustments/new" element={<AdjustmentFormPage />} />
              <Route path="/inventory/adjustments/:adjustmentId" element={<AdjustmentDetailPage />} />
              <Route path="/inventory/transfers" element={<TransferListPage />} />
              <Route path="/inventory/transfers/new" element={<TransferFormPage key="new" />} />
              <Route path="/inventory/transfers/:transferId" element={<TransferDetailPage />} />
              <Route path="/inventory/transfers/:transferId/edit" element={<TransferFormPage key="edit" />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
};