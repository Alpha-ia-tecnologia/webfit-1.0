import { Platform, type AccessibilityActionEvent } from "react-native";

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -Infinity, End: Infinity };

/**
 * Controle que se ajusta passo a passo (o `role="slider"` do web): deslizar para cima ou para baixo no leitor de tela e,
 * no export web, as setas. `onStep` recebe quantos passos andar; infinito é a ponta.
 */
export function adjustable({
  label,
  min,
  max,
  now,
  text,
  onStep,
  isDisabled = false,
}: {
  label: string;
  min: number;
  max: number;
  now: number;
  /** O valor por extenso. */
  text: string | undefined;
  onStep: (steps: number) => void;
  isDisabled?: boolean;
}) {
  const keyboard: object =
    Platform.OS === "web"
      ? {
          onKeyDown: (event: { key: string; preventDefault: () => void; stopPropagation: () => void }) => {
            const steps = STEPS[event.key];
            if (steps === undefined || isDisabled) return;
            event.preventDefault();
            event.stopPropagation();
            onStep(steps);
          },
        }
      : {};
  return {
    accessible: true,
    focusable: !isDisabled,
    accessibilityRole: "adjustable",
    accessibilityLabel: label,
    accessibilityState: { disabled: isDisabled },
    "aria-valuemin": min,
    "aria-valuemax": max,
    "aria-valuenow": now,
    "aria-valuetext": text,
    accessibilityActions: isDisabled ? undefined : [{ name: "increment" }, { name: "decrement" }],
    onAccessibilityAction: (event: AccessibilityActionEvent) => onStep(event.nativeEvent.actionName === "increment" ? 1 : -1),
    ...keyboard,
  } as const;
}
