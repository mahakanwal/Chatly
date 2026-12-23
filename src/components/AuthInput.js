import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';

/** Rounded text field used by the login / signup screens. `secure` adds a show/hide eye. */
export default function AuthInput({ icon, secure = false, right, style, inputRef, ...rest }) {
  const { colors, styles } = useStyles();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secure);
  return (
    <View style={[styles.field, style, focused && styles.focused]}>
      {icon ? <Ionicons name={icon} size={20} color={focused ? colors.accent : colors.textMuted} /> : null}
      <TextInput
        ref={inputRef}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
        onFocus={event=>{setFocused(true); rest.onFocus?.(event);}}
        onBlur={event=>{setFocused(false); rest.onBlur?.(event);}}
        secureTextEntry={hidden}
        style={styles.input}
      />
      {secure ? (
        <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10} accessibilityLabel={hidden ? 'Show password' : 'Hide password'}>
          <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textMuted} />
        </Pressable>
      ) : (
        right || null
      )}
    </View>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderRadius: 15,
    backgroundColor: colors.input,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  focused: { borderColor:colors.accent, backgroundColor:colors.surface },
  input: { flex: 1, color: colors.text, fontSize: 16, marginLeft: 10, paddingVertical: 0 },
}));