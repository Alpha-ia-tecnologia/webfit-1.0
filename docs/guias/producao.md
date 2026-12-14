# Produção

## Estado atual

O WebFit roda de dois jeitos:

- **Local** (padrão): `npm start` escuta em `127.0.0.1:3000`; `npm run start:lan` também aceita o IP do computador
  na rede Wi-Fi (para o app no celular). Um token de sessão por processo protege a API; não há contas.
- **Online** (várias contas): com `WEBFIT_PUBLIC_URL` (https) e `DATABASE_URL`, o servidor exige conta (cadastro por
  convite, `npm run admin`), limita os pedidos de IA por conta e por dia e guarda a cópia de cada pessoa no
  PostgreSQL. Publicação na VPS com Docker e Caddy (HTTPS automático): [guia de publicação](publicacao-vps.md).

Os dados continuam sendo gravados primeiro no aparelho (IndexedDB no web, SQLite no app). A cópia no servidor
(Meu espaço › Ajustes) é opcional no modo local e da conta no modo online; o envio só grava a partir da revisão
de que o aparelho partiu, então dois aparelhos da mesma conta não se apagam em silêncio (detalhes no
[guia do sistema](sistema.md#cópia-no-servidor-opcional)).

## Antes de cada publicação

```sh
npm ci
npm run lint
npm test
npm run test:e2e
npm run db:status        # com DATABASE_URL do banco de produção (pelo túnel SSH)
```

- Com migração pendente, rode `npm run db:migrate` antes de subir a versão nova: no modo online o servidor não
  inicia com migração pendente e diz qual falta. As mais recentes são a `0018_snack_times.sql` (horário dos lanches) e a
  `0019_chat_turn.sql` (anotações da conversa): sem elas, a cópia no servidor recusa os dados. Depois, rode `npm run db:seed` para incluir os alimentos da TBCA no catálogo.
- O banco não pode aceitar conexões da internet: porta publicada só em `127.0.0.1` e acesso pelo túnel SSH
  ([guia de publicação, seção 10](publicacao-vps.md#10-segurança-do-banco)). `npm run test:db` usa só
  `TEST_DATABASE_URL`, um banco de testes.
- O app Android para o servidor online é gerado com `EXPO_PUBLIC_API_URL=https://…`: esse build não aceita HTTP sem
  criptografia (`mobile/app.config.js`).

## Ainda pendente para um lançamento público

1. **Distribuição do app:** chave de upload própria, AAB com `versionCode` crescente, formulário de segurança de
   dados do Google Play (inclui o backup automático do Android), declaração de app de saúde, política de privacidade
   e acesso para a revisão da loja (o cadastro é por convite). O APK de release ainda não foi testado em aparelho.
2. **Cópia no servidor com anexos grandes:** fotos e exames vão no corpo do envio (limite de 64 MB). Enviar os
   anexos à parte, só os novos, é o próximo passo; até lá, quem guarda muitas fotos pode chegar ao limite.
3. **Mesclagem entre aparelhos:** hoje um conflito pede para escolher um lado; mesclar por registro (diário,
   medidas) evitaria a escolha.
4. **Operação:** monitoramento de erros e de disponibilidade, rotação de logs do Docker, imagem do Caddy com versão
   fixa e um teste de restauração real do backup (o `restore-check.sh` só lista o conteúdo).
5. **Conformidade:** dados de saúde são sensíveis (LGPD); finalidade, base legal, retenção (backups guardam contas
   excluídas por até 60 dias), fornecedores de IA e atendimento de direitos precisam estar na política. Conteúdo de
   saúde e a calculadora de dose ainda não passaram por revisão de profissional habilitado nem pela avaliação de
   enquadramento na Anvisa.
