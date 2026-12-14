/**
 * Configuração calculada sobre o app.json (o Expo lê este arquivo e o .env antes do build).
 *
 * HTTP sem criptografia no Android (usesCleartextTraffic) só nos builds para servidor local, o computador
 * na rede Wi-Fi com `npm run dev:lan`, que não tem certificado. O build para o servidor online
 * (EXPO_PUBLIC_API_URL com https://) não aceita HTTP: senha, sessão e dados de saúde não saem sem
 * criptografia nem se alguém digitar um endereço http. WEBFIT_ALLOW_HTTP=1 libera num build https (testes).
 */
const online = /^https:\/\//i.test(process.env.EXPO_PUBLIC_API_URL ?? "");
const allowHttp = !online || process.env.WEBFIT_ALLOW_HTTP === "1";

module.exports = ({ config }) => ({
  ...config,
  plugins: (config.plugins ?? []).map((plugin) =>
    Array.isArray(plugin) && plugin[0] === "expo-build-properties"
      ? [
          plugin[0],
          { ...plugin[1], android: { ...(plugin[1]?.android ?? {}), usesCleartextTraffic: allowHttp } },
        ]
      : plugin,
  ),
});
