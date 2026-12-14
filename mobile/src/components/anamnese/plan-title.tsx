import { type Ref } from "react";
import { View } from "react-native";
import { PLAN_TITLES, type PlanVariant } from "@shared/lib/plan-reveal";
import { AppText } from "@/components/ui";
import { makeStyles } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * "Seu plano inicial," com o primeiro nome na linha de baixo.
 * O título é um cabeçalho focável (tabIndex -1: o foco vai para ele ao pular o carregamento) com o nome
 * acessível "Seu plano inicial, Nome".
 */
export function PlanTitle({ variant, firstName, titleRef }: { variant: PlanVariant; firstName: string; titleRef: Ref<View> }) {
  const styles = useStyles();
  const title = PLAN_TITLES[variant];
  return (
    <View
      ref={titleRef}
      accessible
      accessibilityRole="header"
      accessibilityLabel={firstName ? `${title}, ${firstName}` : title}
      tabIndex={-1}
      style={styles.title}
    >
      <AppText heading size={fontSize["3xl"]}>
        {firstName ? `${title},\n${firstName}` : title}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  title: { alignSelf: "stretch" },
}));
