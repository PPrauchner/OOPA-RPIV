import { useMutation, useQuery } from "convex/react";
import { useState } from "react";

import { api } from "../../../convex/_generated/api";
import { PageHeader } from "@/components/PageHeader";
import { usePermissions } from "@/hooks/usePermissions";

export function ProfilePage() {
  const { user } = usePermissions();
  const activeOrganization = useQuery(api.users.activeOrganization, {});
  const updateMyPreferences = useMutation(api.users.updateMyPreferences);
  const [saving, setSaving] = useState(false);

  if (!user) {
    return null;
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader description={user.email} title={user.nome} />

      {/*
        A separação das duas seções é o requisito da issue #25: quem tem
        vínculo com mais de uma ONG precisa saber, antes de mexer, se está
        mudando algo que a acompanha em todas ou só aqui.
      */}
      <section className="flex flex-col gap-3 border-t pt-5">
        <div>
          <h2 className="font-semibold">Sua conta</h2>
          <p className="text-sm text-muted-foreground">
            Vale em todas as organizações de que você participa.
          </p>
        </div>

        <p className="text-sm">
          <span className="text-muted-foreground">Organização:</span>{" "}
          <span className="font-medium">{user.organizacao}</span>
        </p>

        {user.veterinario ? (
          <p className="text-sm">
            <span className="text-muted-foreground">Marcação:</span>{" "}
            <span className="font-medium">Veterinário</span>
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-3 border-t pt-5">
        <div>
          <h2 className="font-semibold">
            Nesta organização
            {activeOrganization ? (
              <span className="font-normal text-muted-foreground">
                {" "}
                — {activeOrganization.nome}
              </span>
            ) : null}
          </h2>
          <p className="text-sm text-muted-foreground">
            Só afeta esta organização. Em outra, a preferência é independente.
          </p>
        </div>

        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-sm font-medium transition-colors has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground">
          <input
            checked={user.receber_alertas_resgate}
            className="accent-primary"
            disabled={saving}
            onChange={async (event) => {
              setSaving(true);
              try {
                await updateMyPreferences({
                  receber_alertas_resgate: event.target.checked,
                });
              } finally {
                setSaving(false);
              }
            }}
            type="checkbox"
          />
          Receber notificações de alerta de resgate
        </label>
      </section>
    </section>
  );
}
