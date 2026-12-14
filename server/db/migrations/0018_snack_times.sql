-- 0018: horário do lanche da manhã e do lanche da tarde (morningSnackTime e afternoonSnackTime em
-- src/types.ts). Vazio = a pessoa não faz esse lanche. Aplicar depois de 0001–0017. Perfis existentes ficam
-- com os dois vazios: o app continua mostrando "Lanche", sem adivinhar horário, até a pessoa ligar cada um.
-- Texto, e não time, para o vazio ir e voltar igual ao aplicativo. Idempotente: pode ser reaplicada sem efeito.
alter table webfit.profiles
  add column if not exists morning_snack_time text not null default '',
  add column if not exists afternoon_snack_time text not null default '';

alter table webfit.profiles
  drop constraint if exists profiles_morning_snack_time_check,
  add constraint profiles_morning_snack_time_check
    check (morning_snack_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'),
  drop constraint if exists profiles_afternoon_snack_time_check,
  add constraint profiles_afternoon_snack_time_check
    check (afternoon_snack_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$');

comment on column webfit.profiles.morning_snack_time is
  'Horário do lanche da manhã (HH:MM); vazio = a pessoa não marcou esse lanche.';
comment on column webfit.profiles.afternoon_snack_time is
  'Horário do lanche da tarde (HH:MM); vazio = a pessoa não marcou esse lanche.';
