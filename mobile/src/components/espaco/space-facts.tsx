import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { careItemsOf } from "@shared/lib/conditions";
import { goalsFor, localDate } from "@shared/lib/domain";
import { sectionIndexOf } from "@shared/lib/profile-summary";
import { spaceFacts, type SpaceFactTarget } from "@shared/lib/space-face";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { CareSheet } from "./care-chips";
import { EssentialSheet } from "./essential-card";
import { ProfileSectionSheet } from "./profile-section-sheet";
import { TreatmentSheet } from "./treatment-card";

const ROW = 5;
const NARROW = { below: 360, row: 4 };
/** Uma linha até cinco; depois, duas linhas parecidas em vez de um ícone sozinho embaixo. */
const columnsOf = (count: number) => (count <= ROW ? count : Math.min(ROW, Math.ceil(count / 2)));
const SECTION_FIELD: Partial<Record<SpaceFactTarget, string>> = { avoided: "avoidedFoods", routine: "routine" };

/** O que o app sabe da pessoa, em ícones (SpaceFacts do web): alergias e o que evita com a marca de proibido, a caneta e a rotina. */
export function SpaceFacts() {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const router = useRouter();
  const isNarrow = useWindowDimensions().width < NARROW.below;
  const [open, setOpen] = useState<SpaceFactTarget | null>(null);
  const p = state.profile!;
  const facts = spaceFacts(state, localDate());
  const columns = Math.min(columnsOf(facts.length), isNarrow ? NARROW.row : ROW);
  const close = () => setOpen(null);
  const field = open && SECTION_FIELD[open];
  return (
    <>
      <View role="list" aria-label="O que o app sabe" testID="space-facts" style={styles.facts}>
        {facts.map((fact) => (
          <View key={fact.key} role="listitem" style={{ width: `${100 / columns}%` }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={fact.spoken}
              {...webAttrs({ "aria-haspopup": "dialog" })}
              onPress={() => setOpen(fact.target)}
              style={({ pressed }) => [styles.fact, pressed && styles.pressed]}
            >
              <View style={styles.art}>
                {fact.art ? <FoodArt art={fact.art} size={38} /> : <Phosphor name={fact.icon} size={32} color={colors.text} />}
                {fact.isBanned && (
                  <View style={styles.banned}>
                    <Phosphor name="prohibit" size={22} color={colors.tomato} />
                  </View>
                )}
              </View>
              <AppText size={fontSize.base} align="center" lineHeight={fontSize.base * 1.25} numberOfLines={2} style={styles.label}>
                {fact.label}
              </AppText>
            </Pressable>
          </View>
        ))}
      </View>
      {open === "essential" && <EssentialSheet onClose={close} />}
      {open === "treatment" && <TreatmentSheet onClose={close} />}
      {open === "care" && <CareSheet items={careItemsOf(goalsFor(p).careNotes)} onClose={close} />}
      {field ? (
        <ProfileSectionSheet
          index={Math.max(0, sectionIndexOf(field))}
          onClose={close}
          onEdit={(index) => {
            close();
            router.push({ pathname: "/anamnese", params: { secao: String(index) } });
          }}
        />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  facts: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 14,
    marginTop: 14,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.tableLine,
  },
  fact: { alignItems: "center", gap: 6, minHeight: 76 },
  // Um pouco além da coluna: "Amendoim" cabe inteiro com cinco ícones na linha.
  label: { marginHorizontal: -3 },
  pressed: { opacity: 0.5 },
  art: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  banned: { position: "absolute", right: -5, bottom: -5, borderRadius: 11, backgroundColor: colors.bg },
}));
