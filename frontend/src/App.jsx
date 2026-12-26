import { Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import Navbar from './Navbar';
import InstallPWA from './components/InstallPWA';
import Breadcrumbs from './components/Breadcrumbs';
import useAutoLogout from './hooks/useAutoLogout';
import { useState } from 'react';
import { useLocation, useParams, Navigate } from 'react-router-dom';

// Admin pages: members are sent to their dashboard (the server enforces this too)
function AdminOnly({ children }) {
  const role = (localStorage.getItem('role') || '').toLowerCase();
  if (!localStorage.getItem('token')) return <Navigate to="/login" replace />;
  return role === 'admin' ? children : <Navigate to="/dashboard" replace />;
}

// Short invite links: /join/CODE opens sign-up with the invite filled in
function JoinInvite() {
  const { code } = useParams();
  return <Navigate to={`/register?inviteCode=${encodeURIComponent(code || '')}`} replace />;
}
import 'bootstrap/dist/css/bootstrap.min.css';
import './index.css';
import './App.css';
import { MessageCircle, X } from 'lucide-react';

// Lazy load components for better performance
import Home from "./pages/home";
const Login = lazy(() => import("./pages/login"));
const MyProfile = lazy(() => import("./pages/my-profile"));
const Dashboard = lazy(() => import("./pages/dashboard"));
const Register = lazy(() => import("./pages/register"));
const RequestPasswordReset = lazy(() => import("./pages/RequestPasswordReset"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const SavingsAdmin = lazy(() => import("./pages/SavingsAdmin"));
const TableBankingAdmin = lazy(() => import("./pages/TableBankingAdmin"));
const TableBankingMember = lazy(() => import("./pages/TableBankingMember"));
const WhyUs = lazy(() => import("./pages/why-us"));
const ContactUs = lazy(() => import("./pages/ContactUs"));
const TermsAndConditions = lazy(() => import('./pages/TermsAndConditions'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const LoansAndRepayments = lazy(() => import("./pages/LoansAndRepayments"));
const AIDashboard = lazy(() => import('./pages/AIDashboard'));
const WithdrawalRequest = lazy(() => import('./pages/WithdrawalRequest'));
const Subscribe = lazy(() => import('./pages/Subscribe'));
const MemberPerformance = lazy(() => import('./components/MemberPerformance'));
const UserGuide = lazy(() => import('./pages/UserGuide'));
const SupportChat = lazy(() => import('./components/SupportChat'));


function App() {
  // Auto-logout after 30 minutes of inactivity (increased from 10 to prevent premature logouts)
  useAutoLogout(30);

  const [isSupportChatOpen, setIsSupportChatOpen] = useState(false);
  const location = useLocation();

  // Don't show support chat on login/register pages
  const showSupportButton = !['/login', '/register'].includes(location.pathname);

  return (
    <>
      <InstallPWA />
      <Navbar />
      <Breadcrumbs />
      <Suspense fallback={<div className="ui-page"><div className="ui-spinner" style={{ margin: '80px auto' }} role="status" aria-label="Loading" /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/my-profile" element={<MyProfile />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/register" element={<Register />} />
          <Route path="/join/:code" element={<JoinInvite />} />
          <Route path="/request-password-reset" element={<RequestPasswordReset />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/admin-panel" element={<AdminOnly><SavingsAdmin /></AdminOnly>} />
          <Route path="/table-banking-admin" element={<AdminOnly><TableBankingAdmin /></AdminOnly>} />
          <Route path="/table-banking-member" element={<TableBankingMember />} />
          <Route path="/why-us" element={<WhyUs />} />
          <Route path="/contact" element={<ContactUs />} />
          <Route path="/terms" element={<TermsAndConditions />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/loans" element={<LoansAndRepayments />} />
          <Route path="/ai-dashboard" element={<AIDashboard />} />
          <Route path="/performance" element={<MemberPerformance />} />
          <Route path="/user-guide" element={<UserGuide />} />
          <Route path="/withdrawal-request" element={<WithdrawalRequest />} />
          <Route path="/subscribe" element={<Subscribe />} />

          {/* Add more routes as needed */}
        </Routes>
      </Suspense>

      {showSupportButton && (
        <>
          <button
            type="button"
            className="help-fab"
            onClick={() => setIsSupportChatOpen(!isSupportChatOpen)}
            aria-label={isSupportChatOpen ? 'Close help chat' : 'Open help chat'}
          >
            {isSupportChatOpen ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
          </button>
          <SupportChat isOpen={isSupportChatOpen} onClose={() => setIsSupportChatOpen(false)} />
        </>
      )}

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div>&copy; {new Date().getFullYear()} Jaza Nyumba. Savings records for chamas.</div>
          <nav aria-label="Footer">
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/contact">Contact</a>
          </nav>
          <div>
            Built by{' '}
            <a href="https://jbestcodes.github.io/Portfolio-website/" target="_blank" rel="noopener noreferrer">Julie</a>
          </div>
        </div>
      </footer>
    </>
  );
}

export default App;
