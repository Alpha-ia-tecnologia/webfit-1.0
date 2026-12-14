import { useState, type ReactNode } from "react";
import { TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, textSize } from "@/theme/tokens";
import { AppText } from "./text";

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Rótulo, controle e ajuda ou erro (.field). */
export function Field({ label, hint, error, children, style }: FieldProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={[styles.field, style]}>
      <AppText size={fontSize.sm}>
        {label}
      </AppText>
      {children}
      {error ? (
        <AppText size={fontSize.xs} color={colors.errorText} accessibilityRole="alert">
          {error}
        </AppText>
      ) : hint ? (
        <AppText size={fontSize.xs} color={colors.muted} lineHeight={19}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export type TextFieldProps = TextInputProps & { invalid?: boolean };

/** Campo de texto com o foco esmeralda do padrão web. */
export function TextField({
  style,
  multiline,
  invalid = false,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isFocused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...rest}
      multiline={multiline}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        styles.input,
        multiline && styles.multiline,
        isFocused && styles.focused,
        invalid && styles.invalid,
        style,
      ]}
    />
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  field: { gap: 7 },
  input: {
    width: "100%",
    borderWidth: 1.5,
    borderColor: "transparent",
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    backgroundColor: colors.surface2,
    color: colors.text,
    fontFamily: fontFamily(400, false, scheme),
    fontSize: textSize(fontSize.base, scheme),
  },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  focused: { borderColor: colors.text },
  invalid: { borderColor: colors.rose400 },
}));
