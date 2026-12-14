# WebFit Mobile — guia para agentes

Projeto Expo SDK 57 (expo-router, React Native 0.86, React 19) que reutiliza a lógica do app web em `../src`.
Leia a documentação versionada em https://docs.expo.dev/versions/v57.0.0/ antes de usar APIs do Expo.

## Regras

- **Nunca duplique lógica de negócio.** Tipos, esquemas zod, regras de metas (`GOAL_RULES`), calculadora de seringa,
  questionário e opções da anamnese vivem em `../src` e são importados por `@shared/*`. Alterações de regra são feitas
  lá, com os testes do projeto web (`npm test` na raiz).
- Arquivos em `../src` importados daqui devem continuar **sem DOM** (nada de `window`, `document`, CSS). Componentes
  React do web (`../src/components/*.tsx`) não são importados; só `.ts` e o `bodySilhouette.ts` gerado.
- Cores, fontes e sombras vêm de `src/theme/tokens.ts`. Não use valores fixos nas telas.
- Telas em `src/screens`, rotas finas em `src/app`, primitivos em `src/components/ui`. Nomes de arquivo em kebab-case.
- Sombras usam `boxShadow` (string), nova arquitetura habilitada; `reactCompiler` está desligado em `app.json`.
- O caminho do repositório contém `&`: use `node node_modules/<pacote>/bin/...` em vez de `npx`.
- O servidor do agente (Express em `../server`) aceita só hosts locais; com `npm run dev:lan` aceita também o IP do computador na rede. No emulador use `adb reverse tcp:3000 tcp:3000`; em aparelho físico o endereço é configurado em Meu espaço → Preferências → Servidor do agente (`src/lib/api.ts` guarda em `expo-sqlite/kv-store`). O HTTP sem criptografia (`usesCleartextTraffic`) só fica liberado nos builds para servidor local: `app.config.js` o desliga quando `EXPO_PUBLIC_API_URL` é `https://` (servidor online). Em qualquer build, `src/lib/api.ts` não manda senha, sessão, cópia nem pedido ao agente por http para fora da rede local (`allowsCredentials` em `../src/lib/server-discovery.ts`).
- Segredos ficam no `.env.local` da raiz (servidor). Este app só lê `EXPO_PUBLIC_API_URL`.

- Paridade visual com o web: a anamnese segue o layout do web em largura de celular (sem hero: a barra de etapa `step-bar.tsx` é o único cabeçalho e o único voltar; cartão branco com barra fixa via `stickyHeaderIndices`, rodapé fixo, chips em coluna única até 480 dp). Antes de concluir mudanças de tela, compare com `scripts/anamnese-parity.mjs` (web × export web do app) e rode `scripts/anamnese-check.mjs` no export web.
- Régua (`src/components/anamnese/ruler.tsx`): o recuo lateral é metade da largura medida em `onLayout` e o traço fica na borda esquerda do slot de 12 px, como o `.tick` do web; rolagens programáticas são ignoradas por 150 ms para a régua vazia não se preencher sozinha. Não use `numberOfLines` em rótulos posicionados em absoluto: no export web o texto fica limitado a 100% do pai.
- Lembretes locais: `src/lib/reminders.ts` (planReminders é pura; syncReminders reprograma tudo a partir da assinatura do perfil e hábitos). Com dieta salva, `planMenus` (`../src/lib/plan-menu.ts`) põe o cardápio no aviso da refeição, sem calorias. Ditado: `src/components/agente/use-voice.ts`.
- Hoje é uma mesa só (`src/screens/hoje.tsx`, `src/components/mesa/`): o que o balão diz e os botões da barra vêm de `../src/lib/table-voice.ts` e a geometria de `../src/lib/one-table.ts`; a tela só liga cada `TableAct` à função. A barra de abas some no Hoje, mas os `TabTrigger` continuam montados (é por eles que o expo-router conhece as rotas). Nos scripts, saia do Hoje com `goTab`/`openQuick`/`openRest` de `scripts/home-nav.mjs`.
- Teclado: toda tela com campo de texto fica dentro de `KeyboardRoom` (`src/components/ui/keyboard-room.tsx`; `Screen` e `Sheet` já trazem). O app desenha de borda a borda, e sem isso o teclado do Android cobre o campo; o export web não mostra.
- No Hoje, o "voltar" do Android desfaz um passo da mesa de cada vez (`stepBack` em `src/screens/hoje.tsx`). O aviso de um registro que o balão já comenta vira o botão "Desfazer" do fio do dia (`../src/lib/use-inline-undo.ts`): nos scripts, use `getByTestId("thread-undo")`.
- Balão do agente (`src/components/hoje/balloon.tsx`, `guide-peek.tsx`): o que ele diz vem de `../src/lib/guide.ts` e o ritmo de `../src/lib/use-guide.ts`; a tela não escreve frases próprias. Com "reduzir movimento", fala e respostas aparecem inteiras na hora.
- Nada fica invisível à espera de animação: o texto nasce visível e a animação só move ou cresce (`EnterView`, balão). Nas abas, o conteúdo termina com `SCREEN_END`, sem somar a barra nem a área segura: a barra de baixo já ocupa o próprio lugar.
- `expo-speech` (leitura em voz alta) é módulo nativo: um APK feito antes dele precisa de build completo.
- Sobre fundo de tinta (`colors.fill`: aviso, item escolhido), ícone e texto vão em `colors.white` ou `colors.onFillSoft`. `colors.text` é a mesma tinta e some.
- O export web não mostra tudo o que muda no Android. Quatro casos já vistos no emulador:
  - `View` só com `borderRadius` some da árvore; se depois ganha `backgroundColor`, nasce quadrada. Use `collapsable={false}`.
  - O Android corta o texto que passa da altura da linha ("ç" e "g" em Plus Jakarta Sans). `AppText` já dá essa folga; não fixe `lineHeight` de título nas telas.
  - Em `TextInput`, acrescentar sombra, fundo ou contorno no foco troca o recuo pelo padrão do sistema. O fundo deve existir desde o início.
  - `TextInput` não informa linha de base: alinhe a unidade ao lado ("cm", "kg") com `flex-end`.
- Ícones do app (`assets/images`) saem do logo por `CHANNEL=chrome node --import tsx scripts/build-icons.ts`, na raiz; depois é preciso refazer o prebuild.
- Build nativo no Windows: use scripts/build-android.ps1 (espelha mobile/ e src/ em D:\wf-build e compila lá; `-Task assembleRelease` gera o APK instalável em mobile/dist). Junção e subst não funcionam: o autolinking usa realpath e o cmd corta o caminho em &. Ferramentas .bat do SDK (apksigner) também quebram com o caminho real: aponte-as para a cópia em D:\wf-build. android/ é gerado pelo prebuild e ignorado.

## Verificar antes de concluir

```bash
node node_modules/typescript/bin/tsc --noEmit
node node_modules/expo/bin/cli export --platform android
```
