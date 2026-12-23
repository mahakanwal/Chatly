import { systemType } from '../systemType';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import OwnerLists from '../components/OwnerLists';
import OwnerOverview from '../components/OwnerOverview';
import OwnerSignIn from '../components/OwnerSignIn';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

const tabs = {
  Overview: 'grid', Users: 'people', Reports: 'flag', Alerts: 'notifications', Audit: 'time',
};
const stamp = d => d ? new Date(d).toLocaleString() : 'Unknown';
const status = u => u.banned ? 'Banned' : Date.parse(u.suspendedUntil) > Date.now() ?
  'Suspended until ' + stamp(u.suspendedUntil) : u.online ? 'Online' : 'Offline';

export default function OwnerDashboard({ colors }) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" onPress={() => setOpen(true)}
      style={{ backgroundColor: colors.accentFill, borderRadius: 16, padding: 16, marginHorizontal: 16, marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Ionicons name="shield-checkmark-outline" color="white" size={26} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: 'white', fontSize: 17, ...systemType.bold }}>Admin dashboard</Text>
        <Text style={{ color: 'white' }}>Owner only</Text>
      </View>
      <Ionicons name="chevron-forward" color="white" size={20} />
    </Pressable>
    {open && <Panel c={colors} close={() => setOpen(false)} />}
  </>;
}

function Panel({ c, close }) {
  const { token, user } = useAuth();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [page, setPage] = useState('Overview');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const [action, setAction] = useState('');
  const [closed, setClosed] = useState(false);
  const [cursor, setCursor] = useState('');
  const sequence = useRef(0);
  const origin = useRef({ page: 'Users', cursor: '' });
  const card = { backgroundColor: c.surface, borderRadius: 19, borderWidth: 1, borderColor: c.border, padding: 17, gap: 10 };
  const heading = { fontSize: 19, color: c.text, ...systemType.bold };
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 };
  const label = value => <Text style={{ color: c.textSecondary, fontSize: 14 }}>{value}</Text>;
  const field = (hint, value, change, props) => <TextInput value={value} onChangeText={change}
    placeholder={hint} accessibilityLabel={hint} placeholderTextColor={c.textMuted} autoCapitalize="none" autoCorrect={false}
    style={{ color: c.text, backgroundColor: c.input, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 14, padding: 14, fontSize: 16 }} {...props} />;
  const button = (title, onPress, primary = false) => <Pressable accessibilityRole="button" key={title}
    disabled={busy} onPress={onPress} style={{ padding: 13, minHeight: 44, borderRadius: 13, backgroundColor: primary ? c.accent : c.raisedHigh }}>
    <Text style={{ color: primary ? 'white' : c.text, textAlign: 'center', ...systemType.semibold }}>{title}</Text>
  </Pressable>;

  async function request(path, body) {
    if (!API_URL.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(API_URL))
      throw Error('Use a secure server to sign in.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(API_URL + '/api/owner/' + path, {
        method: body ? 'POST' : 'GET', credentials: 'omit', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
          'X-Chatly': 'admin', 'X-Owner-Session': session?.token || '' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401 || res.status === 403) {
        setSession(null);
        setData(null);
        throw Error('Check your owner access, password and fresh authenticator code.');
      }
      if (!res.ok) throw Error(res.status === 429 ? 'Try again in 15 minutes.' : 'Request failed. Refresh to check the result.');
      return await res.json();
    } finally { clearTimeout(timer); }
  }
  function exit() {
    sequence.current++;
    if (session) request('logout', {}).catch(() => {});
    close();
  }
  async function run(fn) {
    const n = ++sequence.current;
    setBusy(true);
    setError('');
    try {
      const apply = await fn();
      if (n === sequence.current) apply();
    } catch (e) {
      if (n === sequence.current) setError(e.message);
    } finally { if (n === sequence.current) setBusy(false); }
  }
  function login() {
    run(async () => {
      const next = await request('login', { password, code });
      return () => { setPassword(''); setCode(''); setPage('Overview'); setSession(next); };
    });
  }
  function load(next, id = '', before = '', reviewed = closed, mutation) {
    const path = next === 'Overview' ? 'stats' : next === 'Users' ? 'users?q=' + encodeURIComponent(query) + '&before=' + before :
      next === 'Account' ? 'users/' + id : next === 'Reports' ? 'reports?closed=' + (reviewed ? '1' : '') + '&before=' + before :
      'events?kind=' + (next === 'Alerts' ? 'alert' : 'audit');
    run(async () => {
      if (mutation) await request(...mutation);
      const result = await request(path);
      return () => {
        if (next === 'Account' && page !== 'Account') origin.current = { page, cursor };
        setData(result); setPage(next); setCursor(before); setClosed(reviewed); setReason(''); setAction('');
      };
    });
  }
  useEffect(() => {
    if (!session) return;
    load('Overview');
    const expiry = setTimeout(close, Math.max(0, session.expires - Date.now()));
    return () => clearTimeout(expiry);
  }, [session]);
  useEffect(() => {
    if (!session || page !== 'Overview' || busy) return;
    const timer = setTimeout(() => load('Overview'), 60000);
    return () => clearTimeout(timer);
  }, [session, page, busy]);

  function profile() {
    const u = data.user;
    const activity = [
      ...data.messages.map(m => [m.createdAt, 'Sent ' + m.type]),
      ...data.calls.map(m => [m.createdAt, m.callType + ' call']),
      ...data.events.map(m => [m.at, m.action]),
    ].sort((a,b) => Date.parse(b[0]) - Date.parse(a[0]));
    return <>
      <View style={card}>
        <Text style={heading}>{u.name || u.username || u._id}</Text>
        {label([u.username, u.email, u.phone].filter(Boolean).join(' · '))}
        {label(status(u))}
        {label('Joined ' + stamp(u.createdAt) + '\nLast seen ' + stamp(u.lastSeen))}
        {String(user._id) !== u._id && (action ? <>
          <Text style={heading}>{action === 'ban' ? 'Ban indefinitely?' : action === 'suspend' ? 'Suspend for 24 hours?' : 'Restore access?'}</Text>
          {field('Reason for audit log', reason, setReason, { maxLength: 300 })}
          {reason.trim() ? button('Confirm', () => load('Account', u._id, '', closed, ['users/' + u._id, { action, reason }]), true) : null}
          {button('Cancel', () => setAction(''))}
        </> : <View style={row}>
          {!u.banned && button('Suspend 24h', () => setAction('suspend'))}
          {!u.banned && button('Ban', () => setAction('ban'))}
          {(u.banned || Date.parse(u.suspendedUntil) > Date.now()) && button('Restore', () => setAction('restore'))}
        </View>)}
      </View>
      <Text style={heading}>Recent activity</Text>
      {activity.map(([at, text], i) => <View style={card} key={i}>{label(stamp(at))}<Text style={{ color: c.text }}>{text}</Text></View>)}
    </>;
  }
  const currentTab = page === 'Account' ? origin.current.page : page;
  const iconButton = (icon, title, press, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={press} disabled={disabled}
      style={({ pressed }) => ({ width: 42, height: 42, alignItems: 'center', justifyContent: 'center',
        borderRadius: 21, backgroundColor: pressed ? c.raisedHigh : c.surface, borderWidth: 1, borderColor: c.border })}>
      {disabled ? <ActivityIndicator size="small" color={c.accent} /> : <Ionicons name={icon} size={21} color={c.text} />}
    </Pressable>
  );
  return <Modal visible animationType="slide" onRequestClose={exit}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {!session ? (
          <OwnerSignIn colors={c} onClose={exit} onSubmit={login} busy={busy} error={error}
            password={password} setPassword={setPassword} code={code} setCode={setCode} />
        ) : <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 16, paddingVertical: 12 }}>
            {page === 'Account' ? iconButton('arrow-back', 'Back to ' + currentTab, () => load(currentTab, '', origin.current.cursor), busy)
              : <Ionicons name="chatbubbles" size={24} color={c.accent} />}
            <Text style={[heading, { flex: 1 }]}>{page === 'Overview' ? 'Dashboard' : page}</Text>
            {page !== 'Account' && iconButton('refresh', 'Refresh ' + page, () => load(page, '', cursor), busy)}
            {iconButton('close', 'Close admin dashboard', exit)}
          </View>
          <ScrollView key={page + cursor + (page === 'Reports' && closed ? 'reviewed' : '')} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 24, gap: 13, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            {error ? <View style={card}>
              <Text accessibilityRole="alert" style={{ color: c.danger }}>{error}</Text>
              {!data && button('Retry', () => load('Overview'), true)}
            </View> : null}
            {busy && page === 'Account' && <ActivityIndicator color={c.accent} />}
            {data && (page === 'Overview'
              ? <OwnerOverview data={data} busy={busy} onReports={() => load('Reports', '', '', false)} />
              : page === 'Account' ? profile() : <OwnerLists {...{ page, data, query, setQuery, busy, closed, cursor, load }} />)}
          </ScrollView>
          <View style={{ borderTopWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
            <View style={{ flexDirection: 'row', width: '100%', maxWidth: 720, alignSelf: 'center', paddingVertical: 7 }}>
              {Object.entries(tabs).map(([name, icon]) => {
                const selected = name === currentTab;
                const color = selected ? c.accent : c.textSecondary;
                return (
                  <Pressable key={name} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected }}
                    disabled={busy} onPress={() => load(name)} style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 3 }}>
                    <View style={{ backgroundColor: selected ? c.accentSoft : 'transparent', borderRadius: 15, paddingVertical: 4, paddingHorizontal: 12 }}>
                      <Ionicons name={selected ? icon : icon + '-outline'} color={color} size={21} />
                    </View>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ color, fontSize: 11, ...systemType.semibold }}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
