import { Layout } from "@/components/Layout";
import { OficioForm } from "@/components/OficioForm";
import { useLocation } from "react-router-dom";

export default function NovoOficio() {
  const location = useLocation();

  return (
    <Layout>
      <OficioForm key={location.key} />
    </Layout>
  );
}
