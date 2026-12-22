import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { systemType } from '../systemType';

export default function OwnerSignIn({
  colors: c, password, setPassword, code, setCode, busy, error, onClose, onSubmit,
}) {
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState('');
  const codeInput = useRef(null);
  const ready = password.length > 0 && /^\d{6}$/.test(code) && !busy;
  const submit = () => { if (ready) onSubmit(); };
  const fieldStyle = key => [
    styles.field,
    { backgroundColor: c.bg, borderColor: focus === key ? c.accent : c.borderStrong },
  ];
  const inputProps = {
    editable: !busy, autoCorrect: false, autoCapitalize: 'none', placeholderTextColor: c.textMuted,
    onBlur: () => setFocus(''), style: [styles.input, { color: c.text }],
  };

  return (
    <>
      <View style={styles.bar}>
        <Ionicons name="chatbubbles" size={23} color={c.accent} />
        <Text style={[styles.barTitle, { color: c.text }]}>Admin dashboard</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close admin dashboard" onPress={onClose}
          style={({ pressed }) => [styles.close, { backgroundColor: pressed ? c.raisedHigh : c.surface, borderColor: c.border }]}>
          <Ionicons name="close" size={22} color={c.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        <View style={styles.wrap}>
          <View style={[styles.halo, { backgroundColor: c.accentSoft }]}>
            <View style={[styles.emblem, { backgroundColor: c.accent }]}>
              <Ionicons name="shield-checkmark" color={c.onAccent} size={34} />
            </View>
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>Owner sign in</Text>
          <Text style={[styles.subtitle, { color: c.textSecondary }]}>Verify your identity to manage Chatly.</Text>
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.label, { color: c.text }]}>Admin password</Text>
            <View style={fieldStyle('password')}>
              <Ionicons name="lock-closed-outline" size={19} color={focus === 'password' ? c.accent : c.textMuted} />
              <TextInput {...inputProps} accessibilityLabel="Admin password" placeholder="Enter password"
                value={password} onChangeText={setPassword} secureTextEntry={!visible}
                onFocus={() => setFocus('password')} returnKeyType="next" submitBehavior="submit"
                onSubmitEditing={() => codeInput.current?.focus()} />
              <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
                onPress={() => setVisible(v => !v)} style={styles.eye}>
                <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={21} color={c.textSecondary} />
              </Pressable>
            </View>
            <Text style={[styles.label, { color: c.text, marginTop: 18 }]}>Authenticator code</Text>
            <View style={fieldStyle('code')}>
              <Ionicons name="keypad-outline" size={19} color={focus === 'code' ? c.accent : c.textMuted} />
              <TextInput {...inputProps} ref={codeInput} accessibilityLabel="Authenticator code"
                placeholder="6-digit code" keyboardType="number-pad" returnKeyType="done"
                value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))}
                onFocus={() => setFocus('code')} onSubmitEditing={submit}
                style={[inputProps.style, code.length > 0 && styles.digits]} />
            </View>
            {error ? <Text accessibilityRole="alert" style={[styles.error, { color: c.danger }]}>{error}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Sign in" accessibilityState={{ disabled: !ready, busy }}
              disabled={!ready} onPress={submit}
              style={({ pressed }) => [styles.submit, { backgroundColor: pressed ? c.accentPressed : c.accent, opacity: ready || busy ? 1 : 0.65 }]}>
              {busy ? <ActivityIndicator color={c.onAccent} /> : <>
                <Text style={[styles.buttonText, { color: c.onAccent }]}>Sign in</Text>
                <Ionicons name="arrow-forward" color={c.onAccent} size={19} />
              </>}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 18, paddingVertical: 10 },
  barTitle: { flex: 1, fontSize: 17, ...systemType.bold },
  close: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, paddingTop: 20, paddingBottom: 58 },
  wrap: { width: '100%', maxWidth: 420, alignItems: 'center' },
  halo: { padding: 10, borderRadius: 40 },
  emblem: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 29, letterSpacing: -0.6, ...systemType.bold, marginTop: 16, textAlign: 'center' },
  subtitle: { fontSize: 14, lineHeight: 21, marginTop: 6, textAlign: 'center' },
  card: {
    width: '100%', marginTop: 26, padding: 20, borderRadius: 24, borderWidth: 1,
    shadowColor: '#101828', shadowOpacity: 0.07, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3,
  },
  label: { fontSize: 14, ...systemType.semibold, marginBottom: 8 },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 14, paddingLeft: 13 },
  input: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 10, paddingVertical: 10, fontSize: 16 },
  eye: { alignItems: 'center', justifyContent: 'center', width: 42, height: 46 },
  digits: { letterSpacing: 5, fontVariant: ['tabular-nums'], ...systemType.semibold },
  error: { marginTop: 14, lineHeight: 20, fontSize: 14 },
  submit: { marginTop: 24, minHeight: 52, paddingVertical: 13, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  buttonText: { fontSize: 16, ...systemType.bold },
});
