import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export function useConfiguracoesIA() {
  const [loading, setLoading] = useState(false);

  const getPromptInstitucional = useCallback(async (): Promise<string | null> => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("configuracoes_ia")
        .select("valor")
        .eq("chave", "prompt_institucional")
        .maybeSingle();

      if (error) {
        console.error("Erro ao buscar prompt institucional:", error);
        return null;
      }

      return data?.valor || null;
    } catch (error) {
      console.error("Erro ao buscar prompt institucional:", error);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    getPromptInstitucional,
    loading,
  };
}
