import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Select } from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getErrorMessage } from "@/lib/auth-errors";

/**
 * O seletor da ONG ativa. **Some para quem tem um vínculo só** — o sistema não
 * mostra um conceito que não diz respeito àquela pessoa; quem atende uma ONG
 * apenas não precisa saber que existem outras.
 *
 * A troca não exige logout: a mutation grava a escolha na conta, e as queries
 * do Convex reagem porque o documento de `users` está no read set delas. O que
 * não some sozinho é o estado local dos componentes — quem cuida disso é o
 * `AppLayout`, remontando a aplicação pela ONG ativa.
 *
 * As queries só rodam com conta resolvida (`isAuthenticated`, que já é falso
 * para conta desativada). `activeOrganization` e `myOrganizations` lançam
 * para conta desativada, e o `useQuery` relança no render: sem o `"skip"`, a
 * aplicação inteira cairia em vez de o seletor simplesmente sumir.
 */
export function OrganizationSwitcher() {
  const navigate = useNavigate();
  const { isAuthenticated } = useCurrentUser();
  const organizations = useQuery(api.users.myOrganizations, isAuthenticated ? {} : "skip");
  const active = useQuery(api.users.activeOrganization, isAuthenticated ? {} : "skip");
  const setActiveOrganization = useMutation(api.users.setActiveOrganization);
  const [error, setError] = useState<string | null>(null);

  // A troca pode ser recusada entre o render e o clique — vínculo revogado, ONG
  // suspensa. Sem tratar, o `value` controlado volta sozinho para a ONG
  // anterior e a pessoa não fica sabendo por quê.
  const trocarOrganizacao = async (organizationId: Id<"organizations">) => {
    setError(null);
    try {
      await setActiveOrganization({ organizationId });
      // A rota atual aponta para registro da ONG anterior, e o isolamento
      // devolve `null` para id alheio: ficar nela faria a página renascer
      // direto em "não encontrado".
      void navigate("/");
    } catch (trocaError) {
      setError(getErrorMessage(trocaError, "Não foi possível trocar de organização."));
    }
  };

  if (!organizations || organizations.length < 2) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <Select
        aria-label="Organização ativa"
        onChange={(event) => {
          // O valor do `select` é string. Em vez de afirmar que ele é um
          // `Id<"organizations">`, procuramos a ONG na lista que montou as
          // opções: o id sai tipado de lá, e valor fora da lista não vira troca.
          const escolhida = organizations.find(
            (organization) => organization._id === event.target.value,
          );
          if (escolhida) {
            void trocarOrganizacao(escolhida._id);
          }
        }}
        value={active?._id ?? ""}
      >
        {organizations.map((organization) => (
          <option key={organization._id} value={organization._id}>
            {organization.nome}
          </option>
        ))}
      </Select>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
