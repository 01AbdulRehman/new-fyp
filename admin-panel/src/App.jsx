import { Navigate, Route, Routes } from "react-router-dom";
import { AdminLogin } from "./pages/AdminLogin";
import { Dashboard } from "./pages/Dashboard";
import { Disputes } from "./pages/Disputes";
import { ProviderVerification } from "./pages/ProviderVerification";
import { ProviderWallets } from "./pages/ProviderWallets";

function App() {
  return (
    <Routes>
      <Route path="/login" element={<AdminLogin />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/disputes" element={<Disputes />} />
      <Route path="/providers" element={<ProviderVerification />} />
      <Route path="/wallets" element={<ProviderWallets />} />
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;
