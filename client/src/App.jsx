import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import RoutePlaceholder from './components/RoutePlaceholder.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import CustomerChatPage from './pages/CustomerChatPage.jsx';
import MyBookingsPage from './pages/MyBookingsPage.jsx';
import CustomerBookingDetailPage from './pages/CustomerBookingDetailPage.jsx';
import CustomerGalleryPage from './pages/CustomerGalleryPage.jsx';
import PaymentResultPage from './pages/PaymentResultPage.jsx';
import AdminConversationsPage from './pages/admin/AdminConversationsPage.jsx';
import AdminConversationDetailPage from './pages/admin/AdminConversationDetailPage.jsx';
import AdminBookingsPage from './pages/admin/AdminBookingsPage.jsx';
import AdminBookingDetailPage from './pages/admin/AdminBookingDetailPage.jsx';
import StaffJobsPage from './pages/StaffJobsPage.jsx';
import SuperadminSettingsPage from './pages/SuperadminSettingsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Layout>
      <Routes>
        {/* Public / Visitor + Customer */}
        <Route path="/" element={<HomePage />} />

        {/* Authentication (G2) */}
        <Route path="/login" element={<LoginPage />} />

        {/* Customer routes (G3, G6, G7, G9) */}
        <Route
          path="/chat"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <CustomerChatPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/my-bookings"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <MyBookingsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/bookings/:id"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <CustomerBookingDetailPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/thanh-toan/ket-qua"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <PaymentResultPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/gallery/:id"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <CustomerGalleryPage />
            </ProtectedRoute>
          }
        />

        {/* Admin routes (G4, G5, G6, G10) */}
        <Route
          path="/admin/conversations"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminConversationsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/conversations/:id"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminConversationDetailPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/bookings"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminBookingsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/bookings/:id"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminBookingDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Staff route (G8) */}
        <Route
          path="/staff/jobs"
          element={
            <ProtectedRoute allowedRoles={['staff']}>
              <StaffJobsPage />
            </ProtectedRoute>
          }
        />

        {/* Superadmin route (G11) */}
        <Route
          path="/superadmin/settings"
          element={
            <ProtectedRoute allowedRoles={['superadmin']}>
              <SuperadminSettingsPage />
            </ProtectedRoute>
          }
        />

        {/* Catch-all 404 */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
