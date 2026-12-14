import {
  CalendarClock,
  Droplets,
  ListChecks,
  MessageCircle,
  Ruler,
  Syringe,
  UtensilsCrossed,
  type AppIcon,
} from "@/components/ui/icons";
import type { ReminderType } from "@shared/lib/reminder-center";

/** Um ícone por tipo de lembrete (NOTIF-01), os mesmos do REMINDER_ICON do web. */
export const REMINDER_ICON: Record<ReminderType, AppIcon> = {
  agua: Droplets,
  refeicao: UtensilsCrossed,
  habito: ListChecks,
  medicao: Ruler,
  injecao: Syringe,
  despensa: CalendarClock,
  conversa: MessageCircle,
};
