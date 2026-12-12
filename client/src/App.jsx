import { Toaster } from "react-hot-toast";
import Home from './pages/client/Home.jsx';
import DreamPage from './pages/client/DreamPage.jsx';
import Dashboard from './pages/client/Dashboard/Dashboard.jsx';
import ClientVipGroups from './components/client/Dashboard/ClientVipGroups.jsx';
import ClientCourses from './components/client/Dashboard/ClientCourses.jsx';
import ClientSignals from './components/client/Dashboard/ClientSignals.jsx';
import ClientSubscribedProducts from './components/client/Dashboard/ClientSubscribedProducts.jsx';
import ClientSupport from './components/client/Dashboard/ClientSupport.jsx';
import EditProfile from './pages/EditProfile.jsx';
import VerifyCode from './pages/VerifyCode.jsx';
import Header from './components/client/Header.jsx';
import About from './components/client/subComponent/AboutDetails.jsx';
import BlogDetail from './components/client/subComponent/BlogDetails.jsx';
import AccountOpening from './components/client/Services/AccountOpening.jsx';
import AccountManagement from './components/client/Services/AccountManagement.jsx';
import PsxRegistration from './components/client/Services/PsxRegistration.jsx';
import VipGroups from './components/client/Services/VipGroups.jsx';
import Products from './components/client/Products/Products.jsx';
import ProductDetail from './components/client/Products/ProductDetail.jsx';
import Academy from './components/client/Academy/Academy.jsx';
import CourseDetail from './components/client/Academy/CourseDetail.jsx';
import MarketWatch from './components/client/MarketWatch/MarketWatch.jsx';
import Community from './components/client/Community/Community.jsx';
import MainBlog from './components/client/mainBlog.jsx';
import Reviews from './components/client/Reviews.jsx';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import Footer from './components/client/Footer.jsx';
import AdminWorkspace from './pages/admin/AdminWorkspace.jsx';
import Login from './pages/Login.jsx';
import SignUp from './pages/SignUp.jsx';
import { useAuth } from './context/authContext.js';
import GlobalMotion from './components/GlobalMotion.jsx';
import GlobalLoadingOverlay from './components/GlobalLoadingOverlay.jsx';
import LegalNotice from './components/client/LegalNotice.jsx';
import Contact from './components/client/Contact.jsx';
import Multicards from './components/client/subComponent/Multicards.jsx';
import PaymentComplete from './pages/PaymentComplete.jsx';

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

const App = () => {
  return (
    <div>
      <GlobalMotion />
      <GlobalLoadingOverlay />
      <Toaster />
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/login" element={<Login />} />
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
        </Route>
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/dashboard/:userId" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/dashboard/vip-groups" element={<RequireAuth><ClientVipGroups /></RequireAuth>} />
        <Route path="/dashboard/courses" element={<RequireAuth><ClientCourses /></RequireAuth>} />
        <Route path="/dashboard/signals" element={<RequireAuth><ClientSignals /></RequireAuth>} />
        <Route path="/dashboard/products" element={<RequireAuth><ClientSubscribedProducts /></RequireAuth>} />
        <Route path="/dashboard/support" element={<RequireAuth><ClientSupport /></RequireAuth>} />
        <Route path="/edit-profile" element={<RequireAuth><EditProfile /></RequireAuth>} />
        <Route path="/dashboard/edit-profile" element={<Navigate to="/edit-profile" replace />} />
        <Route path="/admin/settings" element={<Navigate to="/edit-profile" replace />} />
        <Route path="/dashboard/verify-code" element={<RequireAuth><VerifyCode /></RequireAuth>} />
        <Route path="/admin/*" element={<RequireAuth><AdminWorkspace /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

export default App
