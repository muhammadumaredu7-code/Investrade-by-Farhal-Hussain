import { lazy, Suspense } from 'react';
import { Toaster } from "react-hot-toast";
import Header from './components/client/Header.jsx';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import Footer from './components/client/Footer.jsx';
import { useAuth } from './context/authContext.js';
import GlobalMotion from './components/GlobalMotion.jsx';
import GlobalLoadingOverlay from './components/GlobalLoadingOverlay.jsx';

const Home = lazy(() => import('./pages/client/Home.jsx'));
const DreamPage = lazy(() => import('./pages/client/DreamPage.jsx'));
const Dashboard = lazy(() => import('./pages/client/Dashboard/Dashboard.jsx'));
const ClientVipGroups = lazy(() => import('./components/client/Dashboard/ClientVipGroups.jsx'));
const ClientCourses = lazy(() => import('./components/client/Dashboard/ClientCourses.jsx'));
const ClientSignals = lazy(() => import('./components/client/Dashboard/ClientSignals.jsx'));
const ClientSubscribedProducts = lazy(() => import('./components/client/Dashboard/ClientSubscribedProducts.jsx'));
const ClientSupport = lazy(() => import('./components/client/Dashboard/ClientSupport.jsx'));
const TeamMemberAccountRequests = lazy(() => import('./components/client/Dashboard/TeamMemberAccountRequests.jsx'));
const EditProfile = lazy(() => import('./pages/EditProfile.jsx'));
const VerifyCode = lazy(() => import('./pages/VerifyCode.jsx'));
const About = lazy(() => import('./components/client/subComponent/AboutDetails.jsx'));
const BlogDetail = lazy(() => import('./components/client/subComponent/BlogDetails.jsx'));
const AccountOpening = lazy(() => import('./components/client/Services/AccountOpening.jsx'));
const AccountManagement = lazy(() => import('./components/client/Services/AccountManagement.jsx'));
const PsxRegistration = lazy(() => import('./components/client/Services/PsxRegistration.jsx'));
const VipGroups = lazy(() => import('./components/client/Services/VipGroups.jsx'));
const Products = lazy(() => import('./components/client/Products/Products.jsx'));
const ProductDetail = lazy(() => import('./components/client/Products/ProductDetail.jsx'));
const Academy = lazy(() => import('./components/client/Academy/Academy.jsx'));
const CourseDetail = lazy(() => import('./components/client/Academy/CourseDetail.jsx'));
const MarketWatch = lazy(() => import('./components/client/MarketWatch/MarketWatch.jsx'));
const Community = lazy(() => import('./components/client/Community/Community.jsx'));
const MainBlog = lazy(() => import('./components/client/mainBlog.jsx'));
const Reviews = lazy(() => import('./components/client/Reviews.jsx'));
const AdminWorkspace = lazy(() => import('./pages/admin/AdminWorkspace.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const SignUp = lazy(() => import('./pages/SignUp.jsx'));
const LegalNotice = lazy(() => import('./components/client/LegalNotice.jsx'));
const Contact = lazy(() => import('./components/client/Contact.jsx'));
const Multicards = lazy(() => import('./components/client/subComponent/Multicards.jsx'));
const PaymentComplete = lazy(() => import('./pages/PaymentComplete.jsx'));
const PaymentBankTransfer = lazy(() => import('./pages/PaymentBankTransfer.jsx'));

const RouteFallback = () => (
  <div className="min-h-[40vh] bg-[#020602]" role="status" aria-label="Loading page" />
);

const ClientLayout = () => (
  <>
    <Header />
    <Outlet />
    <Footer />
  </>
);

const RequireAuth = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  return user ? children : <Navigate to="/login" replace />;
};

const RequireTeamMember = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'team_member'
    ? children
    : <Navigate to={user._id || user.id ? `/dashboard/${encodeURIComponent(user._id || user.id)}` : '/dashboard'} replace />;
};

const App = () => {
  return (
    <div>
      <GlobalMotion />
      <GlobalLoadingOverlay />
      <Toaster />
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/sign-in" element={<Navigate to="/login" replace />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/sign-up" element={<Navigate to="/signup" replace />} />
        <Route path="/write-blog" element={<Navigate to="/blogs" replace />} />
        <Route path="/verify-code" element={<VerifyCode />} />
        <Route element={<ClientLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/dream" element={<DreamPage />} />
          <Route path="/services" element={<Multicards />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/blog/:id" element={<BlogDetail />} />
          <Route path="/account-opening" element={<AccountOpening />} />
          <Route path="/account-management" element={<AccountManagement />} />
          <Route path="/psx-registration" element={<PsxRegistration />} />
          <Route path="/vip-groups" element={<VipGroups />} />
          <Route path="/products" element={<Products />} />
          <Route path="/product/:id" element={<ProductDetail />} />
          <Route path="/academy" element={<Academy />} />
          <Route path="/academy/:id" element={<CourseDetail />} />
          <Route path="/market-watch" element={<MarketWatch />} />
          <Route path="/community" element={<Community />} />
          <Route path="/blogs" element={<MainBlog />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/privacy-policy" element={<LegalNotice documentType="privacy-policy" />} />
          <Route path="/terms" element={<LegalNotice documentType="terms" />} />
          <Route path="/risk-disclosure" element={<LegalNotice documentType="risk-disclosure" />} />
          <Route path="/payment-complete" element={<PaymentComplete />} />
          <Route path="/payment-bank-transfer" element={<PaymentBankTransfer />} />
        </Route>
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/dashboard/:userId" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/dashboard/vip-groups" element={<RequireAuth><ClientVipGroups /></RequireAuth>} />
        <Route path="/dashboard/courses" element={<RequireAuth><ClientCourses /></RequireAuth>} />
        <Route path="/dashboard/signals" element={<RequireAuth><ClientSignals /></RequireAuth>} />
        <Route path="/dashboard/products" element={<RequireAuth><ClientSubscribedProducts /></RequireAuth>} />
        <Route path="/dashboard/support" element={<RequireAuth><ClientSupport /></RequireAuth>} />
        <Route path="/dashboard/account-requests" element={<RequireTeamMember><TeamMemberAccountRequests /></RequireTeamMember>} />
        <Route path="/edit-profile" element={<RequireAuth><EditProfile /></RequireAuth>} />
        <Route path="/dashboard/edit-profile" element={<Navigate to="/edit-profile" replace />} />
        <Route path="/admin/settings" element={<Navigate to="/edit-profile" replace />} />
        <Route path="/dashboard/verify-code" element={<RequireAuth><VerifyCode /></RequireAuth>} />
        <Route path="/admin/*" element={<RequireAuth><AdminWorkspace /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </div>
  )
}

export default App
