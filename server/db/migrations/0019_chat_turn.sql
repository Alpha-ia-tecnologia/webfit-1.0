-- 0019: a parte da conversa que o app resolve sozinho, sem IA (chatTurnSchema em src/types.ts): o que foi anotado,
-- a pergunta que espera o "sim" com a hora em que a pessoa contou, e o que falta dizer. Aplicar depois de 0001–0018.
-- Compatível com bancos anteriores: mensagens antigas ficam com turn nulo e continuam só com o texto. Vale para os dois
-- lados da conversa (na mensagem da pessoa, só diz que ela foi falada). Idempotente: pode ser reaplicada sem efeito.
alter table webfit.chat_messages
  add column if not exists turn jsonb;

alter table webfit.chat_messages
  drop constraint if exists chat_messages_turn_check,
  add constraint chat_messages_turn_check
    check (turn is null or (jsonb_typeof(turn) = 'object' and octet_length(turn::text) <= 100000));

comment on column webfit.chat_messages.turn is
  'Registros, pergunta aberta e atalhos da conversa local (chatTurnSchema); text continua sendo a versão legível.';
