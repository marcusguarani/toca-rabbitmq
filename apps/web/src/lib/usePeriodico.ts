import { useCallback, useEffect, useRef, useState } from "react";
import { ErroApi } from "./api";

/**
 * Busca um dado e repete a cada `intervaloMs`, enquanto `ativo`.
 * Mantém o último dado válido mesmo quando uma atualização falha.
 */
export function usePeriodico<T>(buscar: () => Promise<T>, intervaloMs: number, ativo = true, deps: unknown[] = []) {
  const [dado, setDado] = useState<T | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [carregando, setCarregando] = useState(true);
  const buscarRef = useRef(buscar);
  buscarRef.current = buscar;

  const atualizar = useCallback(async () => {
    try {
      const novo = await buscarRef.current();
      setDado(novo);
      setErro(null);
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi(0, "erro", "Falha ao atualizar."));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    setCarregando(true);
    void atualizar();
    if (!ativo) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void atualizar();
    }, intervaloMs);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atualizar, intervaloMs, ativo, ...deps]);

  return { dado, erro, carregando, atualizar };
}
