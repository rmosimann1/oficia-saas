import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Dashboard from "./pages/Dashboard";
import Auth from "./pages/Auth";
import NovoOficio from "./pages/NovoOficio";
import OficioDetalhe from "./pages/OficioDetalhe";
import ConfiguracoesIA from "./pages/ConfiguracoesIA";
import NotFound from "./pages/NotFound";
import UpdatePassword from "./pages/UpdatePassword";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AdminRoute } from "@/components/AdminRoute";
import GerenciamentoUsuarios from "./pages/GerenciamentoUsuarios";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/update-password" element={<UpdatePassword />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/novo"
              element={
                <ProtectedRoute>
                  <NovoOficio />
                </ProtectedRoute>
              }
            />
            <Route
              path="/oficio/:id"
              element={
                <ProtectedRoute>
                  <OficioDetalhe />
                </ProtectedRoute>
              }
            />
            <Route
              path="/configuracoes/ia"
              element={
                <AdminRoute>
                  <ConfiguracoesIA />
                </AdminRoute>
              }
            />
            <Route
              path="/configuracoes/usuarios"
              element={
                <AdminRoute>
                  <GerenciamentoUsuarios />
                </AdminRoute>
              }
            />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
