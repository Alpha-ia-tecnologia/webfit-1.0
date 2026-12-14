# Gramática de gráficos

Os gráficos do WebFit são poucos e se repetem de propósito: quem aprende a ler um anel no Hoje sabe ler o do Diário, o do registro rápido e o do app nativo. Não há biblioteca de gráficos. A geometria fica em [`src/lib/charts.ts`](../../src/lib/charts.ts) e, para os gráficos de uma tela só, no módulo de domínio (`evolution.ts`, `treatment.ts`, `exam-result.ts`, `body-metrics.ts`). É a mesma para o SVG da web e o `react-native-svg` do app. Nenhum componente calcula circunferência, escala ou caminho por conta própria.

## Formas

| Forma | Geometria | Onde aparece | Regras |
| --- | --- | --- | --- |
| Anel de progresso | `arcDash`, `arcLength` | Prato do Hoje (`dayRimDash`), combinados e atalhos do Hoje, anéis do dia no Agente, linha de partida, quanto falta da anamnese | Começa no topo (`rotate(-90)`). Sem progresso, não desenha arco, porque a ponta redonda viraria um ponto. Acima de 100%, fica cheio e neutro. |
| Anel segmentado | `ringSegments` | Próxima dose da caneta (`NextDoseRing`), mini prato do plano (`MiniPlate`) | Segmentos iguais com folga entre eles. |
| Rosca proporcional | `donutArcs` | Proporção P/C/G no Diário com as calorias ocultas | Fatias proporcionais; fatia vazia some sem deixar folga. |
| Borda do prato | `rimPoint`, `rimShareAt`, `dialValue` (`one-table.ts`) | Porção e meta no Hoje (`RimKnob`) | A volta não fecha: no máximo, a ponta para um pouco antes do começo. O dedo que cruza o começo não salta de uma ponta à outra. Setas e, no app, ações de aumentar e diminuir fazem o mesmo. |
| Sete pratos | `weekPlates`, `weekPlateAt` (`one-table.ts`) | Semana no Hoje | O dedo percorre os pratos e o balão conta o dia. Dia sem registro fica só com a trilha, sem cor de alerta. |
| Anel que se gira | `dialTurn`, `dialValue`, `dialArc` (`dial.ts`) | Porção no prato do Agente, peso e copos no registro (`Dial`) | Uma volta vai do mínimo ao máximo. A alça acompanha o dedo, o valor anda em passos, e ao soltar ela encaixa no passo. Passar do alto para na ponta, sem saltar para a outra. O valor digitável continua ao lado quando a precisão importa. |
| Anel que se divide | `ringSlices`, `dragRing` (`macro-ring.ts`) | Metas no Meu espaço (`GoalRing`) | Três fatias que somam 100%, cada uma com pelo menos 10%. A alça move energia só entre as duas vizinhas. |
| Copos da meta | `waterCups` (`space-face.ts`) | Meta de água no Meu espaço (`WaterGoal`) | 16 copos de 250 ml (mais quando a meta passa de 4 L). Rolar a página por cima não muda a meta. |
| Semana em anéis | Três segmentos por dia | `WeekStrip` | Só mostra presença (água, refeição, combinado), sem marca de falta nem sequência. |
| Barra até a meta | `scaleX(percent / 100)` | kcal do Diário, macros do Hoje e do Diário | Anima só `transform`. |
| Barras da semana | `weekView` (`agent-day.ts`) | `WeekBars` no Agente, na conversa vazia e nas respostas sobre a semana | Sete barras que se tocam; os ícones trocam o assunto. Calorias ocultas contam refeições. |
| Palco da Evolução | `weightStage`, `barStage`, `cellStage` (`evolution-stage.ts`) | `EvolStage` | Um gráfico para todos os assuntos: curva do peso com os pontos, a meta que se puxa e o cone da previsão; barras ou calendário para o resto. Sem meta nem doses em perfil calmo. O chat usa `WeightTrendChart` para o peso de 8 semanas. |
| Rostos e cápsula de sono | `wellbeingTrend` (`wellbeing-trend.ts`) | `WellbeingCard` na Evolução (7 dias) e parte 3 de "Sua semana" | Rosto do último humor do dia (sem vermelho) ou anel tracejado; cápsula de 12 × 44 px cheia até 12 h. Leitura cruzada só descritiva, com 4 dias pareados e aviso de que não há relação de causa. |
| Mapa de humor 28 dias | `wellbeingTrend(...).rows` | `WellbeingCard` com "28 dias" | Grade 4 × 7 como a consistência; rosto de 24 px ou anel tracejado; hoje contornado com `--wf-marker`. Forma e tom, nunca só cor. |
| Stories da semana | `weekRecap`, `slideTitles` (`week-recap.ts`) | `WeekStories` (Hoje às segundas e Evolução) | 5 partes; barra de progresso anima só `transform` e dita o avanço de 6 s; pausa com botão, toque longo, aba oculta e foco de teclado. Sem avanço automático com movimento reduzido. Imagem opcional (`weekShare`) desenhada no aparelho, sem peso, calorias, medicação, humor ou sono. |
| Minitendência | `sparklinePath` | Medidas na silhueta, mesmo exame em laudos diferentes | Só com 2 ou mais valores; sem eixo nem cor por valor. |
| Régua de faixas iguais | `bandPosition` | IMC (`bmiGauge`) na anamnese; régua da bula na Seringa e dose | Faixas de mesma largura, marcador dentro da faixa ativa. O IMC usa só ardósia, sem cor por faixa; a régua da bula destaca a faixa no tom de medicação e hachura "Acima". |
| Faixa do laudo | `biomarkerScale` (`exam-result.ts`) | `BiomarkerRow` nos exames | Zona impressa em cinza neutro e valor em navy, só com número e referência simples; fora da barra, seta neutra. Sem cor por resultado. |
| Alturas relativas | `relativeHeights` | Doses no "Meu tratamento", cascata basal → gasto → meta do plano inicial | Piso de altura para valores positivos; zero some. |

## Cores

- Macros sempre nas mesmas cores: proteína `--wf-mesa-protein` (amarelo), carboidratos `--wf-mesa-carbs` (marrom) e gorduras `--wf-mesa-fat` (verde), com o ovo, o pão e o abacate ao lado (`MACRO_ART`). Use `MacroStat` para o ponto na cor certa.
- Domínios pelos tons de `domainTone`: água `water`, comida `food`, combinados `habit`, corpo `body`, medicação `medication` e bem-estar `mind`.
- Vermelho nunca significa "passou da meta". Acima do planejado, o gráfico fica neutro ou usa o tom de atenção. A variação entre pesagens usa navy, nunca vermelho nem verde.
- No tema escuro, macros e tons trocam para `darkMacroColor` e `darkDomainTone` pelas mesmas variáveis. Os gráficos usam só `var(--wf-*)` ou `currentColor`, nunca hexadecimal. A seringa e as ilustrações de aplicação desenham com `--wf-art-*` sobre papel claro nos dois temas. Veja [Tokens e tema](tokens-e-tema.md).

## Acessibilidade

- Todo gráfico tem um resumo em texto: `role="img"` com `aria-label`, ou o próprio botão descreve o que mostra. O SVG em si fica `aria-hidden`.
- O resumo diz os números que o desenho mostra: "Água registrada nesta semana: Seg 2,1 L, …; meta de 2 L por dia, atingida em 3 dias".
- Com as calorias ocultas, nenhum resumo menciona kcal. O prato mostra "Seu dia" com as refeições feitas, e a rosca do Diário, só proporções.

## Movimento

- Os arcos crescem com `transition` em `stroke-dasharray`, e as barras em `height` ou `transform`.
- Entradas e celebrações usam as molas `--wf-spring-*`, geradas de `motion.spring`.
- Com `prefers-reduced-motion`, tudo aparece no estado final.
