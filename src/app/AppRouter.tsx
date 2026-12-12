
import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { MainLayout } from '../components/layout/MainLayout'
import { AdminLayout } from '../components/layout/AdminLayout'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'

// Public Website Pages
import { HomePage } from '../pages/HomePage'
import { AboutPage } from '../pages/AboutPage'
import { ContactPage } from '../pages/ContactPage'
import { ServicesPage } from '../pages/ServicesPage'
import { NotFoundPage } from '../pages/NotFoundPage'

// Authentication Pages
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'

// Customer Pages
import { CustomerDashboard } from '../pages/customer/CustomerDashboard'
import { ShopPage } from '../pages/customer/ShopPage'
import { ProductDetailsPage } from '../pages/customer/ProductDetailsPage'
import { CartPage } from '../pages/customer/CartPage'
import { CheckoutPage } from '../pages/customer/CheckoutPage'
import { MyOrdersPage } from '../pages/customer/MyOrdersPage'
import { OrderDetailsPage } from '../pages/customer/OrderDetailsPage'
import { MyProfilePage } from '../pages/customer/MyProfilePage'
import { MyAddressesPage } from '../pages/customer/MyAddressesPage'

// Administrator Pages
import { AdminDashboard } from '../pages/admin/AdminDashboard'
import { ProductsPage } from '../pages/admin/ProductsPage'
import { OrdersPage } from '../pages/admin/OrdersPage'
import { CustomersPage } from '../pages/admin/CustomersPage'
import { InventoryPage } from '../pages/admin/InventoryPage'
import { SuppliersPage } from '../pages/admin/SuppliersPage'
import { PurchaseOrdersPage } from '../pages/admin/PurchaseOrdersPage'
import { DeliveriesPage } from '../pages/admin/DeliveriesPage'
import { POSPage } from '../pages/admin/POSPage'
import { PaymentsPage } from '../pages/admin/PaymentsPage'
import { ReceiptsPage } from '../pages/admin/ReceiptsPage'
import { ReportsPage } from '../pages/admin/ReportsPage'
import { AuditLogsPage } from '../pages/admin/AuditLogsPage'
import { SettingsPage } from '../pages/admin/SettingsPage'
import { WebsiteContentPage } from '../pages/admin/WebsiteContentPage'
import { StaffPage } from '../pages/admin/StaffPage'

// Staff Dashboard Pages
import { StaffDashboard } from '../pages/staff/StaffDashboard'
import { StaffOrdersPage } from '../pages/staff/StaffOrdersPage'
import { StaffInventoryPage } from '../pages/staff/StaffInventoryPage'
import { StaffPOSPage } from '../pages/staff/StaffPOSPage'
import { StaffAccountPage } from '../pages/staff/StaffAccountPage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Authentication */}
        <Route path="/login" element={<LoginPage portal="any" />} />
        <Route path="/customer/login" element={<LoginPage portal="customer" />} />
        <Route path="/staff/login" element={<LoginPage portal="staff" />} />
        <Route path="/admin/login" element={<LoginPage portal="admin" />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Customer Routes */}
        <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
          <Route path="/customer" element={<CustomerDashboard />} />
          <Route path="/customer/shop" element={<ShopPage />} />
          <Route path="/customer/product/:slug" element={<ProductDetailsPage />} />
          <Route path="/customer/cart" element={<CartPage />} />
          <Route path="/customer/checkout" element={<CheckoutPage />} />
          <Route path="/customer/orders" element={<MyOrdersPage />} />
          <Route path="/customer/orders/:orderId" element={<OrderDetailsPage />} />
          <Route path="/customer/profile" element={<MyProfilePage />} />
          <Route path="/customer/addresses" element={<MyAddressesPage />} />
        </Route>

        {/* Administrator Routes */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/products" element={<ProductsPage />} />
            <Route path="/admin/orders" element={<OrdersPage />} />
            <Route path="/admin/customers" element={<CustomersPage />} />
            <Route path="/admin/inventory" element={<InventoryPage />} />
            <Route path="/admin/suppliers" element={<SuppliersPage />} />
            <Route path="/admin/purchase-orders" element={<PurchaseOrdersPage />} />
            <Route path="/admin/deliveries" element={<DeliveriesPage />} />
            <Route path="/admin/pos" element={<POSPage />} />
            <Route path="/admin/payments" element={<PaymentsPage />} />
            <Route path="/admin/receipts" element={<ReceiptsPage />} />
            <Route path="/admin/reports" element={<ReportsPage />} />
            <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
            <Route path="/admin/settings" element={<SettingsPage />} />
            <Route path="/admin/website-content" element={<WebsiteContentPage />} />
            <Route path="/admin/staff" element={<StaffPage />} />
          </Route>
        </Route>

        {/* Staff Routes */}
        <Route element={<ProtectedRoute allowedRoles={['staff']} />}>
          <Route path="/staff" element={<StaffDashboard />} />
          <Route path="/staff/orders" element={<StaffOrdersPage />} />
          <Route path="/staff/inventory" element={<StaffInventoryPage />} />
          <Route path="/staff/pos" element={<StaffPOSPage />} />
          <Route path="/staff/account" element={<StaffAccountPage />} />
        </Route>

        {/* Public Website */}
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
