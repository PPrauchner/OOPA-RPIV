import { useEffect } from "react";

/**
 * Nomeia a aba do navegador. Quem tem varios vinculos abre a aplicacao em
 * mais de uma aba, e a aba precisa dizer em qual ONG cada uma esta operando.
 * Sem titulo (marca ainda resolvendo), a aba fica com o que ja tinha — trocar
 * por um nome provisorio faria a ONG piscar com a identidade errada.
 */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    if (!title) {
      return;
    }

    const anterior = document.title;
    document.title = title;

    return () => {
      document.title = anterior;
    };
  }, [title]);
}
