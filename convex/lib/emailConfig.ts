/**
 * A configuracao do envio de e-mail, lida do ambiente. Mora fora de
 * `emails.ts` porque aquele modulo roda no runtime Node, e quem precisa checar
 * a configuracao antes de enviar — o convite, em `users.ts` — nao roda.
 */
export type EmailConfig = {
  apiKey: string;
  fromEmail: string;
  siteUrl: string;
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Envio de e-mail não configurado: defina ${name}.`);
  }
  return value;
}

export function requireEmailConfig(): EmailConfig {
  return {
    apiKey: requireEnv("RESEND_API_KEY"),
    fromEmail: requireEnv("RESEND_FROM_EMAIL"),
    siteUrl: requireEnv("SITE_URL").replace(/\/$/, ""),
  };
}
