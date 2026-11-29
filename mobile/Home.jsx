import React, {useRef} from 'react';
import {Image, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View} from 'react-native';
import {STAGES} from '../growth.js';
import JobSearchButton from './jobs/JobSearchButton';
import {fonts, palette, surfaces} from './theme';

const brandMark = require('../brand/logo-m2.png');
const stageArt = {
  bebe: require('../hero.jpg'),
  'primera-infancia': require('./assets/etapas/primeras-rutinas.png'),
  'transicion-kinder': require('./assets/etapas/entrada.png'),
  preescolar: require('./assets/etapas/preescolar.png'),
  primaria: require('./assets/etapas/primaria.png'),
  secundaria: require('./assets/etapas/secundaria.png'),
  adolescencia: require('./assets/etapas/adolescencia.png'),
};

const icons = {
  person: require('./assets/icons/person.png'),
  guarderias: require('./assets/icons/care.png'),
  tramites: require('./assets/icons/paper.png'),
  juego: require('./assets/icons/play.png'),
  relevo: require('./assets/icons/people.png'),
  salida: require('./assets/icons/clock.png'),
  preescolar: require('./assets/icons/school.png'),
  escuela: require('./assets/icons/message.png'),
  aprendizaje: require('./assets/icons/book.png'),
  autonomia: require('./assets/icons/plan.png'),
  familia: require('./assets/icons/people.png'),
  steps: require('./assets/icons/steps.png'),
  arrow: require('./assets/icons/arrow.png'),
  chevron: require('./assets/icons/chevron.png'),
};

function Icon({name, size = 24, color = palette.lavender}) {
  return <Image accessible={false} source={icons[name] || icons.familia}
    style={{width:size, height:size, tintColor:color}} resizeMode="contain" />;
}

function ageText(months) {
  if (!Number.isInteger(months) || months < 0) return '';
  if (!months) return 'Menos de un mes';
  if (months < 12) return months === 1 ? '1 mes' : months + ' meses';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearsLabel = years === 1 ? '1 año' : years + ' años';
  if (years >= 3 || !rest) return yearsLabel;
  return yearsLabel + ' y ' + (rest === 1 ? '1 mes' : rest + ' meses');
}

function ActionRow({ action, primary, onPress }) {
  const detailId = 'action-detail-' + action.id;
  return (
    <View style={[styles.action, primary && styles.primaryAction]}>
      <View style={[styles.actionIcon, primary && styles.primaryIcon]}>
        <Icon name={action.id} color={primary ? palette.plum : palette.lavender} />
      </View>
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.actionCopy}>
        <Text style={[styles.actionTitle, primary && styles.primaryTitle]}>{action.title}</Text>
        <Text nativeID={detailId} style={[styles.detail, primary && styles.primaryDetail]}>{action.detail}</Text>
      </View>
      <Icon name="chevron" size={17} color={primary ? palette.plum : palette.lavender} />
      <Pressable accessibilityRole="button" accessibilityLabel={action.title} accessibilityHint={action.detail}
        aria-describedby={detailId} onPress={onPress}
        style={({pressed, focused}) => [styles.actionHit, primary && styles.primaryHit, pressed && styles.actionHighlight, focused && styles.focused]}/>
    </View>
  );
}

function HeaderButton({ label, icon, onPress, accessibleLabel, profile }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibleLabel || label} onPress={onPress}
    style={({pressed, focused}) => [styles.headerButton, profile && styles.profileButton,
      pressed && styles.pressed, focused && styles.focused]}>
    <Icon name={icon} size={17}/>
    <Text style={styles.headerLabel}>{label}</Text>
  </Pressable>;
}

export default function Home({
  child, stage, today, onAction, onProfile, childrenList = [], onSelectChild, onExplore, onAgenda, onMemories, agendaPreview,
}) {
  const {width, fontScale} = useWindowDimensions();
  const compact = width < 620 || fontScale >= 1.6;
  const wide = width >= 850 && fontScale < 1.5;
  const tiny = width < 365 || fontScale >= 1.4;
  const name = child?.name || 'tu familia';
  const age = ageText(stage.ageMonths);
  const date = (today ? new Date(today + 'T12:00:00') : new Date()).toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
  const tabs = useRef(new Map());
  let art = stageArt[stage.id];
  if ((stage.id === 'bebe' || stage.id === 'primera-infancia') && stage.ageMonths >= 48) {
    const ageStage = STAGES.findLast(item => stage.ageMonths >= item.minMonths);
    art = stageArt[ageStage.id];
  }
  const ask = <Pressable accessibilityRole="button" accessibilityLabel="Hablar con alfre.si"
    accessibilityHint="Abre la SI de Mom² para consultar la etapa o el horario de tu familia."
    onPress={() => onAction('preguntar')} style={({pressed, focused}) => [styles.ask,
      compact && styles.askMobile, pressed && styles.pressed, focused && styles.focused]}>
    <Icon name="escuela" size={19} color={palette.plum}/>
    <Text style={styles.askLabel}>Hablar con alfre.si</Text>
  </Pressable>;
  const agenda = agendaPreview || (onAgenda && (
    <HeaderButton label="Mi agenda" icon="salida" onPress={onAgenda}/>
  ));
  const actions = (
    <View style={styles.actionSection}>
      <Text accessibilityRole="header" style={[styles.sectionHeading, wide && styles.sectionHeadingWide]}>Para hoy</Text>
      <Text style={styles.sectionSummary}>{stage.summary}</Text>
      <View style={styles.actionList}>
        {stage.actions.map((action, index) => <ActionRow key={action.id} action={action} primary={index === 0}
          onPress={() => onAction(action.id)}/>)}
      </View>
    </View>
  );
  const next = (
    <View style={styles.next}>
      <View style={styles.nextIntro}>
        <Icon name="steps" size={19}/>
        <Text style={styles.nextLabel}>{stage.next ? 'La siguiente etapa' : 'Etapas de crecimiento'}</Text>
      </View>
      {stage.next && <>
        <Text accessibilityRole="header" style={styles.nextTitle}>{stage.next.title}</Text>
        <Text style={styles.detail}>{stage.next.detail}</Text>
      </>}
      <Pressable accessibilityRole="button" onPress={onExplore} style={({pressed, focused}) => [
        styles.explore, pressed && styles.pressed, focused && styles.focused]}>
        <Text style={styles.exploreText}>Explorar las etapas</Text>
        <Icon name="arrow" size={15}/>
      </Pressable>
    </View>
  );
  const jobs = <JobSearchButton quiet onPress={() => onAction('empleo')} detail="Compara vacantes, guarderías y cuánto te quedaría al mes." />;
  return <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}
    showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <View style={[styles.page, !compact && styles.pageWide]}>
      <View style={styles.topbar}>
        <View accessible accessibilityRole="image" accessibilityLabel="Mom al cuadrado" style={styles.brand}>
          <Image source={brandMark} accessible={false} resizeMode="contain" style={styles.mark}/>
          {!tiny && <Text accessible={false} style={styles.wordmark}>Mom²</Text>}
        </View>
        <View style={styles.headerActions}>
          {onMemories && <HeaderButton label="Mis recuerdos" icon="aprendizaje" onPress={onMemories}/>}
          <HeaderButton label="Mi perfil" accessibleLabel="Abrir mi perfil" icon="person" onPress={onProfile} profile/>
        </View>
      </View>
      {childrenList.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist" accessibilityLabel="Elegir el perfil de un hijo o hija"
        contentContainerStyle={styles.childOptions} keyboardShouldPersistTaps="handled">
        {childrenList.map((member, index) => {
          const selected = member.id === child.id;
          const webKeys = Platform.OS === 'web' ? {
            tabIndex: selected ? 0 : -1,
            onKeyDown: event => {
              const last = childrenList.length - 1;
              const nextIndex = {ArrowLeft:(index + last) % childrenList.length,
                ArrowRight:(index + 1) % childrenList.length, Home:0, End:last}[event.key];
              if (nextIndex === undefined) return;
              event.preventDefault();
              const id = childrenList[nextIndex].id;
              onSelectChild(id);
              tabs.current.get(id)?.focus();
            },
          } : {};
          return <Pressable key={member.id} {...webKeys}
            ref={element => { if (element) tabs.current.set(member.id,element); else tabs.current.delete(member.id); }} accessibilityRole="tab" accessibilityState={{selected}} aria-selected={selected}
            accessibilityLabel={'Ver el día de ' + member.name} onPress={() => onSelectChild(member.id)}
            style={({pressed}) => [styles.childOption, selected && styles.currentOption, pressed && styles.pressed]}>
            <Text style={[styles.childName, selected && styles.currentName]}>{member.name}</Text>
          </Pressable>;
        })}
      </ScrollView>}


      <View style={[styles.hero, !compact && styles.heroWide]}>
        <View style={[styles.heroTop, !compact && styles.heroTopWide]}>
          <View style={[styles.heroCopy, !compact && styles.heroCopyWide]}>
            <Text style={[styles.date, compact && styles.dateMobile]}>{date.charAt(0).toUpperCase() + date.slice(1)}</Text>
            <Text accessibilityRole="header" style={[styles.title, !compact && styles.titleWide, tiny && styles.titleSmall]}>Hoy con {name}</Text>
            <Text style={[styles.stage, !compact && styles.stageWide]}>
              {stage.title}{age ? ' · ' + age : ''}
            </Text>
            {stage.source === 'familia' && <Text style={styles.source}>Etapa elegida por la familia</Text>}
            {ask}
          </View>
          {!!art && <View style={[styles.artPanel, !compact && styles.artWide]}>
            <Image accessible={false} source={art} resizeMode="cover" style={styles.photo}/>
          </View>}
        </View>
      </View>
      {wide ? (
        <View style={styles.columns}>
          <View style={styles.mainColumn}>{actions}</View>
          <View style={styles.sideColumn}>{agenda}{next}{jobs}</View>
        </View>
      ) : (
        <View style={styles.mobileStack}>{agenda}{actions}{next}{jobs}</View>
      )}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.ivory },
  scroll: { alignItems: 'center', flexGrow: 1 },
  page: { width: '100%', maxWidth: 1250, paddingHorizontal: 16, paddingBottom: 36 },
  pageWide: { paddingHorizontal: 38, paddingBottom: 56 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6,
    paddingVertical: 10, marginBottom: 10, borderBottomColor: '#DBD4DC', borderBottomWidth: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  mark: { width: 37, height: 29 },
  wordmark: { color: palette.lavender, fontFamily: fonts.heading, fontSize: 22, letterSpacing: -1.3 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  headerButton: { minHeight: 44, paddingHorizontal: 9, paddingVertical: 7, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 13 },
  profileButton: { borderWidth: 1, borderColor: '#D6CEDA', backgroundColor: palette.surface, paddingHorizontal: 12 },
  headerLabel: { color: palette.lavender, fontFamily: fonts.strong, fontSize: 13, lineHeight: 19, flexShrink: 1 },
  childOptions: { flexDirection: 'row', gap: 8, paddingVertical: 5, paddingBottom: 12 },
  childOption: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: '#CFC6D7',
    borderRadius: 18, paddingVertical: 6, paddingHorizontal: 15, backgroundColor: palette.surface },
  currentOption: { backgroundColor: palette.lavender, borderColor: palette.lavender },
  childName: { fontFamily: fonts.strong, fontSize: 14, color: palette.lavender },
  currentName: { color: palette.ivory },
  hero: { ...surfaces.feature, marginTop: 4, backgroundColor: palette.lavender, overflow: 'hidden' },
  heroWide: { marginTop: 12 },
  heroTop: { flexDirection: 'row', alignItems: 'stretch', minHeight: 192 },
  heroTopWide: { minHeight: 268 },
  heroCopy: { flex: 1, minWidth: 0, alignSelf: 'center', paddingLeft: 21, paddingRight: 8, paddingVertical: 18, gap: 6 },
  heroCopyWide: { paddingLeft: 38, paddingRight: 18, paddingVertical: 28, gap: 6 },
  date: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 21, color: palette.blush },
  dateMobile: { fontSize: 12, lineHeight: 18 },
  title: { fontFamily: fonts.heading, color: palette.ivory, fontSize: 35, lineHeight: 41, letterSpacing: -1.8 },
  titleWide: { fontSize: 55, lineHeight: 65, letterSpacing: -2.8 },
  titleSmall: { fontSize: 30, lineHeight: 36, letterSpacing: -1.3 },
  stage: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20, color: palette.ivory },
  stageWide: { fontSize: 17, lineHeight: 25 },
  source: { color: palette.blush, fontSize: 12, lineHeight: 18, fontFamily: fonts.body },
  artPanel: { width: '36%', overflow: 'hidden', backgroundColor: palette.blush, borderTopLeftRadius: 75, borderBottomLeftRadius: 9 },
  artWide: { width: '44%', borderTopLeftRadius: 145, borderBottomLeftRadius: 18 },
  photo: { position: 'absolute', width: '100%', height: '100%' },
  ask: { ...surfaces.inset, alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: palette.blush, paddingVertical: 9, paddingHorizontal: 15, marginTop: 8 },
  askMobile: { maxWidth: '100%', marginTop: 8, paddingHorizontal: 9, gap: 5 },
  askLabel: { color: palette.plum, fontFamily: fonts.strong, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 30, marginTop: 28 },
  mainColumn: { flex: 1.55, minWidth: 0 },
  sideColumn: { flex: 1, minWidth: 0, gap: 16 },
  mobileStack: { marginTop: 17, gap: 20 },
  actionSection: { gap: 5 },
  sectionHeading: { fontFamily: fonts.heading, color: palette.charcoal, letterSpacing: -1, fontSize: 25, lineHeight: 33 },
  sectionHeadingWide: { fontSize: 31, lineHeight: 40, letterSpacing: -1.3 },
  sectionSummary: { fontFamily: fonts.body, color: palette.muted, fontSize: 15, lineHeight: 22, maxWidth: 540 },
  actionList: { marginTop: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 5, paddingVertical: 15,
    borderBottomWidth: 1, borderBottomColor: '#DAD3DA', minHeight: 78 },
  primaryAction: { ...surfaces.card, backgroundColor: palette.salmon, borderColor: palette.salmon,
    borderBottomColor: palette.salmon, paddingHorizontal: 18, paddingVertical: 20, marginBottom: 5, minHeight: 94 },
  actionCopy: { flex: 1, minWidth: 0, gap: 4 },
  actionIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  primaryIcon: { ...surfaces.inset, width: 42, height: 42, backgroundColor: palette.blush },
  actionTitle: { color: palette.charcoal, fontFamily: fonts.heading, fontSize: 16, lineHeight: 22, letterSpacing: -.4 },
  primaryTitle: { fontSize: 19, lineHeight: 25, letterSpacing: -.6 },
  detail: { fontFamily: fonts.body, color: palette.muted, fontSize: 14, lineHeight: 21 },
  primaryDetail: { color: '#40363C' },
  actionHit: { ...StyleSheet.absoluteFillObject, ...surfaces.inset },
  primaryHit: { borderRadius: surfaces.card.borderRadius },
  actionHighlight: { backgroundColor: 'rgba(81,68,119,0.12)' },
  next: { ...surfaces.card, paddingHorizontal: 20, paddingVertical: 16, gap: 6 },
  nextIntro: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  nextLabel: { fontFamily: fonts.strong, fontSize: 13, lineHeight: 19, color: palette.lavender, flexShrink: 1 },
  nextTitle: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 27, color: palette.plum, letterSpacing: -.6 },
  explore: { minHeight: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start' },
  exploreText: { color: palette.lavender, fontFamily: fonts.strong, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  focused: { borderColor: palette.lilac, borderWidth: 2 },
  pressed: { opacity: .78 },
});
