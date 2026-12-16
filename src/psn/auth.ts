import {
  exchangeAccessCodeForAuthTokens,
  exchangeNpssoForAccessCode,
  type AuthorizationPayload,
} from "psn-api";

export async function authenticatePsn(npsso: string): Promise<AuthorizationPayload> {
  if (!npsso || !npsso.trim()) {
    throw new Error(
      "PSN_NPSSO não informado. Configure a variável de ambiente PSN_NPSSO (ou Secret no GitHub Actions)."
    );
  }

  try {
    const accessCode = await exchangeNpssoForAccessCode(npsso.trim());
    const authTokens = await exchangeAccessCodeForAuthTokens(accessCode);
    return { accessToken: authTokens.accessToken };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Falha ao autenticar na PSN com o PSN_NPSSO fornecido. ` +
        `Verifique se o token não expirou (ele costuma durar ~60 dias). Detalhe: ${message}`
    );
  }
}
