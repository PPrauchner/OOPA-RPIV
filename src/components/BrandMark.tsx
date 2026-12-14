import { DogIcon } from "lucide-react";

export type Brand = {
  nome_exibido: string;
  logo_url: string | null;
  cor_marca: string | null;
};

/**
 * A marca da ONG no topo da aplicacao. Enquanto a marca nao resolve, so o
 * simbolo aparece: mostrar um nome provisorio faria a ONG piscar com a
 * identidade errada a cada carregamento.
 */
export function BrandMark({ brand, subtitle }: { brand?: Brand | null; subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      {brand?.logo_url ? (
        <img
          alt={brand.nome_exibido}
          className="size-9 rounded-xl object-cover"
          src={brand.logo_url}
        />
      ) : (
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <DogIcon aria-hidden="true" className="size-5" />
        </span>
      )}
      <div className="min-w-0 leading-tight">
        <p className="font-heading text-lg font-bold tracking-tight">{brand?.nome_exibido}</p>
        {subtitle ? <p className="truncate text-xs opacity-70">{subtitle}</p> : null}
      </div>
    </div>
  );
}
