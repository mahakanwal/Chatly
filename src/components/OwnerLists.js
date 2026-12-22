import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { formatTime, initials } from '../utils/format';
import { systemType } from '../systemType';

const dateLabel = value => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const when = value => dateLabel(value) + '  ·  ' + formatTime(value);
const shortId = id => '#' + String(id).slice(-6).toUpperCase();
const actionLabels = {
  'Applied restore': 'Access restored', 'Applied ban': 'Account banned', 'Applied suspend': 'Account suspended',
  'Set report to reviewed': 'Report reviewed', 'Set report to open': 'Report reopened',
};
const category = action => /sign|login/i.test(action) ? 'Access' : /report/i.test(action) ? 'Reports' : 'Accounts';

function Icon({ name, color, text }) {
  return <View style={{ width: 42, height: 42, borderRadius: text ? 21 : 14, backgroundColor: color + '1C', alignItems: 'center', justifyContent: 'center' }}>
    {text ? <Text style={{ color, fontSize: 15, ...systemType.bold }}>{text}</Text> : <Ionicons name={name} color={color} size={20} />}
  </View>;
}

function Switch({ options, selected, select, busy }) {
  const { styles: s, colors: c } = useStyles();
  return <View style={s.switch}>
    {options.map(label => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: label === selected }}
      disabled={busy} onPress={() => select(label)} style={[s.segment, label === selected && { backgroundColor: c.accent }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[s.segmentText, label === selected && { color: c.onAccent }]}>{label}</Text>
    </Pressable>)}
  </View>;
}

function Directory({ data, query, setQuery, busy, load }) {
  const { styles: s, colors: c } = useStyles();
  return <>
    <View style={[s.card, s.row, { padding: 6, paddingLeft: 14 }]}>
      <Ionicons name="search" size={20} color={c.textMuted} />
      <TextInput accessibilityLabel="Search by name, username, ID, email or phone" placeholder="Find a user"
        value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
        onSubmitEditing={() => !busy && load('Users')} placeholderTextColor={c.textMuted} style={s.search} />
      {query ? <Pressable accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={6}>
        <Ionicons name="close-circle" size={19} color={c.textMuted} />
      </Pressable> : null}
      <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Search" onPress={() => load('Users')} style={s.go}>
        <Ionicons name="arrow-forward" color={c.onAccent} size={20} />
      </Pressable>
    </View>
    <Text style={s.sub}>Search by name, username, ID, email or phone</Text>
    {!!data.length && <>
      <View style={s.between}>
        <Text style={s.heading}>Accounts</Text>
        <Text style={s.sub}>{data.length} shown</Text>
      </View>
      <View style={s.card}>
        {data.map((u, i) => {
          const state = u.banned ? 'Banned' : Date.parse(u.suspendedUntil) > Date.now() ? 'Suspended' : u.online ? 'Online' : 'Offline';
          const color = { Banned: c.danger, Suspended: s.tones.gold, Online: c.success, Offline: c.textMuted }[state];
          const name = u.name || u.username || shortId(u._id);
          const tint = [s.tones.teal, s.tones.purple, s.tones.blue, s.tones.gold][parseInt(u._id.slice(-2), 16) % 4] || s.tones.teal;
          return <Pressable key={u._id} disabled={busy} accessibilityRole="button" onPress={() => load('Account', u._id)}
            style={({ pressed }) => [s.row, s.person, i > 0 && s.line, pressed && { backgroundColor: c.raisedHigh }]}>
            <Icon text={initials(name)} color={tint} />
            <View style={s.body}>
              <Text numberOfLines={1} style={s.name}>{name}</Text>
              <Text numberOfLines={1} style={s.sub}>{u.username ? '@' + u.username : shortId(u._id)}</Text>
              <Text style={s.caption}>Joined {dateLabel(u.createdAt)}</Text>
            </View>
            <View style={[s.row, { gap: 5 }]}>
              <View style={{ height: 7, width: 7, borderRadius: 4, backgroundColor: color }} />
              <Text style={[s.caption, { color }]}>{state}</Text>
            </View>
            <Ionicons name="chevron-forward" color={c.textMuted} size={15} />
          </Pressable>;
        })}
      </View>
    </>}
  </>;
}

function Reports({ data, closed, load, busy, cursor }) {
  const { styles: s, colors: c } = useStyles();
  const tint = closed ? s.tones.teal : s.tones.gold;
  return <>
    <Switch options={['Open', 'Reviewed']} selected={closed ? 'Reviewed' : 'Open'} busy={busy}
      select={tab => load('Reports', '', '', tab === 'Reviewed')} />
    {data.map(item => (
      <View key={item._id} style={[s.card, s.padded]}>
        <View style={s.row}>
          <Icon name={closed ? 'checkmark-done' : 'flag-outline'} color={tint} />
          <View style={s.body}>
            <Text style={s.name}>Report {shortId(item._id)}</Text>
            <Text style={s.caption}>{when(item.createdAt)}</Text>
          </View>
        </View>
        <Text selectable style={s.reason}>{item.reason || 'Account report'}</Text>
        {item.evidence && <View style={[s.evidence, { borderLeftColor: tint }]}>
          <Text style={s.caption}>Reported message</Text>
          <Text selectable style={s.quote}>{item.evidence.text || 'Attachment withheld'}</Text>
        </View>}
        <View style={[s.row, { flexWrap: 'wrap' }]}>
          {item.reported && <Pressable disabled={busy} accessibilityRole="button" style={s.secondary} onPress={() => load('Account', item.reported)}>
            <Text style={s.action}>View account</Text>
          </Pressable>}
          <Pressable disabled={busy} accessibilityRole="button" style={s.primary}
            onPress={() => load('Reports', '', cursor, closed, ['reports/' + item._id, { closed: !closed }])}>
            <Text style={[s.action, { color: c.onAccent }]}>{closed ? 'Reopen' : 'Mark reviewed'}</Text>
          </Pressable>
        </View>
      </View>
    ))}
  </>;
}

function Alerts({ data, load, busy }) {
  const { styles: s, colors: c } = useStyles();
  return <>
    <View style={[s.row, s.notice, { backgroundColor: s.tones.gold + '14' }]}>
      <Ionicons name="shield-checkmark-outline" color={s.tones.gold} size={24} />
      <View style={s.body}>
        <Text style={s.name}>Safety signals</Text>
        <Text style={s.sub}>Check the context before taking action. An alert alone does not prove fraud.</Text>
      </View>
    </View>
    {data.map(item => {
      const [icon, color, type] = /link/i.test(item.action) ? ['link', s.tones.purple, 'Link activity']
        : /account/i.test(item.action) ? ['people-outline', s.tones.blue, 'New account']
        : /same text/i.test(item.action) ? ['copy-outline', s.tones.teal, 'Repeated content']
        : ['flash-outline', s.tones.gold, 'Message volume'];
      return <View key={item._id} style={[s.card, s.padded]}>
        <View style={s.row}>
          <Icon name={icon} color={color} />
          <View style={s.body}>
            <Text style={[s.action, { color }]}>{type}</Text>
            <Text style={s.caption}>{when(item.at)}</Text>
          </View>
        </View>
        <Text style={s.reason}>{item.action}</Text>
        {item.note ? <Text selectable style={s.sub}>{item.note}</Text> : null}
        {item.target && <Pressable accessibilityRole="button" disabled={busy} onPress={() => load('Account', item.target)} style={[s.between, s.line, { paddingTop: 12 }]}>
          <Text style={s.sub}>Account {shortId(item.target)}</Text>
          <View style={s.row}>
            <Text style={s.action}>View account</Text>
            <Ionicons name="arrow-forward" color={c.text} size={16} />
          </View>
        </Pressable>}
      </View>;
    })}
  </>;
}

function AuditNote({ note }) {
  const { styles: s } = useStyles();
  const [expanded, setExpanded] = useState(false);
  const ids = /^[a-f0-9]{24}(,[a-f0-9]{24})*$/i.test(note);
  const text = ids ? note.split(',').join(', ') : note;
  if (text.length <= 85) return <Text selectable style={s.sub}>{text}</Text>;
  return <>
    <Text selectable numberOfLines={expanded ? undefined : 2} style={s.sub}>{text}</Text>
    <Pressable accessibilityRole="button" onPress={() => setExpanded(!expanded)} style={{ paddingVertical: 6 }}>
      <Text style={[s.action, { color: s.tones.blue }]}>{expanded ? 'Show less' : 'Show more'}</Text>
    </Pressable>
  </>;
}

function Audit({ data, busy, load }) {
  const { styles: s, colors: c } = useStyles();
  const [filter, setFilter] = useState('All');
  const groups = new Map();
  for (const event of data) {
    if (filter !== 'All' && category(event.action) !== filter) continue;
    const date = dateLabel(event.at);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(event);
  }
  return <>
    <Switch options={['All', 'Access', 'Accounts', 'Reports']} selected={filter} select={setFilter} busy={busy} />
    {Array.from(groups, ([date, events]) => <View key={date} style={{ gap: 10 }}>
      <Text style={s.heading}>{date}</Text>
      <View style={[s.card, { paddingHorizontal: 15 }]}>
        {events.map((item, index) => {
          const [icon, tint] = /rejected|ban|suspend/i.test(item.action) ? ['alert-circle-outline', c.danger]
            : category(item.action) === 'Access' ? ['key-outline', s.tones.teal]
            : category(item.action) === 'Reports' ? ['flag-outline', s.tones.gold] : ['person-outline', s.tones.purple];
          return <View key={item._id} style={[s.row, { alignItems: 'stretch' }]}>
            <View style={{ alignItems: 'center', paddingTop: 16, paddingBottom: index === events.length - 1 ? 16 : 0 }}>
              <Icon name={icon} color={tint} />
              {index < events.length - 1 && <View style={{ width: 2, flex: 1, backgroundColor: c.borderStrong, marginBottom: -14 }} />}
            </View>
            <View style={[s.body, { paddingVertical: 18 }, index > 0 && s.line]}>
              <View style={s.between}>
                <Text style={[s.name, { flex: 1 }]}>{actionLabels[item.action] || item.action}</Text>
                <Text style={s.caption}>{formatTime(item.at)}</Text>
              </View>
              {item.note ? <AuditNote note={item.note} /> : null}
              {item.target ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => load('Account', item.target)}
                hitSlop={5} style={[s.row, { paddingVertical: 4 }]}>
                <Text style={[s.sub, { color: s.tones.blue }]}>Account {shortId(item.target)}</Text>
                <Ionicons name="arrow-forward" color={s.tones.blue} size={14} />
              </Pressable> : null}
            </View>
          </View>;
        })}
      </View>
    </View>)}
    {!groups.size && data.length > 0 && <Text style={s.sub}>No matching events in the latest activity.</Text>}
  </>;
}

const pages = { Users: Directory, Reports, Alerts, Audit };
export default function OwnerLists(props) {
  const { styles: s, colors: c } = useStyles();
  const { page, data, cursor, busy, closed, load } = props;
  const List = pages[page];
  const empty = { Users: 'No matching users', Reports: closed ? 'No reviewed reports' : 'No open reports', Alerts: 'No alerts', Audit: 'No activity yet' };
  return <>
    <List {...props} />
    {!data.length && <View style={[s.card, { alignItems: 'center', gap: 12, paddingVertical: 38 }]}>
      <Ionicons name="file-tray-outline" size={32} color={c.textMuted} />
      <Text style={s.heading}>{empty[page]}</Text>
    </View>}
    {!!cursor && <Pressable accessibilityRole="button" style={s.secondary} disabled={busy} onPress={() => load(page)}><Text style={s.action}>First page</Text></Pressable>}
    {data.length === 30 && ['Users', 'Reports'].includes(page) &&
      <Pressable accessibilityRole="button" style={s.secondary} disabled={busy} onPress={() => load(page, '', data[29]._id)}><Text style={s.action}>Next page</Text></Pressable>}
  </>;
}

const useStyles = createThemeStyles(({ colors: c, isDark }) => {
  const row = { flexDirection: 'row', alignItems: 'center', gap: 10 };
  const button = { flexGrow: 1, minHeight: 44, paddingHorizontal: 10, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 13 };
  return {
    tones: isDark ? { teal: '#51DAC2', purple: '#BCA5FF', blue: '#82B8FF', gold: '#FFC16E' }
      : { teal: '#087961', purple: '#7444C6', blue: '#216AC2', gold: '#A05508' },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 20, overflow: 'hidden' },
    padded: { padding: 16, gap: 13 },
    row, between: { ...row, justifyContent: 'space-between' },
    line: { borderTopWidth: 1, borderColor: c.divider },
    body: { flex: 1, minWidth: 0, gap: 4 },
    heading: { color: c.text, ...systemType.bold, fontSize: 17 },
    name: { color: c.text, ...systemType.semibold, fontSize: 15 },
    sub: { color: c.textSecondary, fontSize: 13, lineHeight: 19 },
    caption: { color: c.textMuted, fontSize: 12 },
    action: { color: c.text, ...systemType.semibold, fontSize: 13 },
    search: { flex: 1, minWidth: 0, color: c.text, fontSize: 16, paddingVertical: 10 },
    go: { width: 42, height: 42, backgroundColor: c.accent, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    person: { paddingHorizontal: 12, paddingVertical: 15, gap: 8 },
    switch: { ...row, gap: 3, padding: 4, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border },
    segment: { alignItems: 'center', flex: 1, minHeight: 40, justifyContent: 'center', borderRadius: 12 },
    segmentText: { color: c.textSecondary, fontSize: 13, ...systemType.semibold },
    reason: { color: c.text, fontSize: 16, lineHeight: 22, ...systemType.medium },
    evidence: { backgroundColor: c.bg, padding: 12, borderRadius: 10, borderLeftWidth: 3, gap: 5 },
    quote: { color: c.textSecondary, fontSize: 14, lineHeight: 20 },
    secondary: { ...button, backgroundColor: c.raisedHigh },
    primary: { ...button, backgroundColor: c.accent },
    notice: { padding: 16, borderRadius: 18, gap: 13 },
  };
});
