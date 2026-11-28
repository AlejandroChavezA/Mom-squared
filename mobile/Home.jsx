import React, {useRef} from 'react';
import {Image, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View} from 'react-native';
import {STAGES} from '../growth.js';
import {fonts, palette} from './theme';

const brandMark = require('../brand/app-192.png');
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

function ActionCard({action, primary, wide, onPress}) {
  const detailId = 'action-detail-' + action.id;
  return <View style={[styles.action, wide && styles.wideAction, primary && styles.primaryAction]}>
    <View style={[styles.actionIcon, primary && styles.primaryIcon]}>
      <Icon name={action.id} color={primary ? palette.plum : palette.lavender} />
    </View>
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.actionCopy}>
      <Text style={styles.actionTitle}>{action.title}</Text>
      <Text nativeID={detailId} style={[styles.detail, primary && styles.primaryDetail]}>{action.detail}</Text>
    </View>
    <View style={wide ? styles.desktopArrow : styles.actionArrow}>
      <Icon name="arrow" size={19} color={primary ? palette.charcoal : palette.lavender}/>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={action.title}
      aria-describedby={detailId} accessibilityHint={action.detail} onPress={onPress}
      style={({pressed}) => [styles.actionHitArea, pressed && styles.actionHighlight]}/>
  </View>;
}

export default function Home({child, stage, onAction, onProfile, childrenList = [], onSelectChild, onExplore}) {
  const {width, fontScale} = useWindowDimensions();
  const landscape = width >= 680 && fontScale < 1.65;
  const wideCards = width >= 840 && fontScale < 1.45;
  const name = child?.name || 'tu familia';
  const age = ageText(stage.ageMonths);
  const tabs = useRef(new Map());
  let art = stageArt[stage.id];
  if ((stage.id === 'bebe' || stage.id === 'primera-infancia') && stage.ageMonths >= 48) {
    // Keep the family's chosen activities while showing artwork for the child's age.
    const ageStage = STAGES.findLast(item => stage.ageMonths >= item.minMonths);
    art = stageArt[ageStage.id];
  }
  const next = stage.next;
  return <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}
    showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <View style={[styles.page, landscape && styles.pageWide]}>
      <View style={styles.topbar}>
        <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel="Mom al cuadrado">
          <Image source={brandMark} accessible={false} style={styles.mark}/>
          <Text accessible={false} allowFontScaling={false} style={styles.wordmark}>Mom</Text>
          <Text accessible={false} allowFontScaling={false} style={styles.exponent}>2</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir mi perfil" onPress={onProfile}
          style={({pressed}) => [styles.profile, pressed && styles.pressed]}>
          <Icon name="person" size={18}/><Text style={styles.profileLabel}>Mi perfil</Text>
        </Pressable>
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
            ref={element => { if (element) tabs.current.set(member.id,element); else tabs.current.delete(member.id); }} accessibilityRole="tab" accessibilityState={{selected}}
            accessibilityLabel={'Ver el día de ' + member.name} onPress={() => onSelectChild(member.id)}
            style={({pressed}) => [styles.childOption, selected && styles.currentOption, pressed && styles.pressed]}>
            <Text style={[styles.childName, selected && styles.currentName]}>{member.name}</Text>
          </Pressable>;
        })}
      </ScrollView>}

      <View style={styles.greeting}>
        <Text accessibilityRole="header" style={[styles.title, landscape && styles.titleWide]}>Hoy con {name}</Text>
        {!!age && <Text style={styles.age}>{age}</Text>}
      </View>

      <View style={[styles.hero, landscape && styles.heroWide]}>
        {!!art && <View style={[styles.artPanel, landscape && styles.artWide]}>
          <Image accessible={false} source={art} resizeMode="cover" style={styles.art}/>
        </View>}
        <View style={[styles.stageCopy, landscape && styles.stageWide]}>
          <Text style={styles.stageLabel}>{stage.source === 'familia' ? 'Etapa que eligió tu familia' : 'Etapa actual'}</Text>
          <Text accessibilityRole="header" style={[styles.stageTitle, landscape && styles.stageTitleWide]}>{stage.title}</Text>
          <Text style={styles.stageSummary}>{stage.summary}</Text>
        </View>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Preguntar a Mom²"
        onPress={() => onAction('preguntar')} style={({pressed}) => [styles.ask, pressed && styles.pressed]}>
        <View style={styles.askIcon}><Icon name="escuela" size={21} color={palette.ivory}/></View>
        <Text style={styles.askLabel}>Preguntar a Mom²</Text><Icon name="chevron" size={17}/>
      </Pressable>

      <Text accessibilityRole="header" style={styles.sectionHeading}>Para hoy</Text>
      <View style={[styles.actions, wideCards && styles.actionsWide]}>
        {stage.actions.map((action, i) => <ActionCard key={action.id} action={action} primary={i === 0}
          wide={wideCards} onPress={() => onAction(action.id)}/>)}
      </View>

      <View style={styles.next}>
        <View style={styles.nextHeader}>
          <Icon name="steps" size={20}/>
          <Text style={styles.nextLabel}>{next ? 'La siguiente etapa' : 'Etapas de crecimiento'}</Text>
        </View>
        {next && <View style={styles.nextText}>
          <Text accessibilityRole="header" style={styles.nextTitle}>{next.title}</Text>
          <Text style={styles.detail}>{next.detail}</Text>
        </View>}
        <Pressable accessibilityRole="button" onPress={onExplore}
          style={({pressed}) => [styles.explore, pressed && styles.pressed]}>
          <Text style={styles.exploreText}>Explorar las etapas</Text><Icon name="arrow" size={16}/>
        </Pressable>
      </View>
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen:{flex:1, backgroundColor:palette.ivory},
  scroll:{alignItems:'center', flexGrow:1},
  page:{width:'100%', maxWidth:1120, paddingHorizontal:18, paddingTop:12, paddingBottom:32},
  pageWide:{paddingHorizontal:36, paddingTop:18, paddingBottom:44},
  topbar:{flexDirection:'row', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:10, marginBottom:22},
  brand:{flexDirection:'row', alignItems:'center', height:48},
  mark:{width:34, height:34, marginRight:6},
  wordmark:{fontFamily:fonts.logo, fontSize:31, lineHeight:42, color:palette.lavender, letterSpacing:-2.35},
  exponent:{alignSelf:'flex-start', marginTop:5, marginLeft:1, fontFamily:fonts.logo, fontSize:15, lineHeight:21, color:palette.lavender},
  profile:{minHeight:44, paddingHorizontal:14, flexDirection:'row', gap:7, alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:'#D9D1DD', backgroundColor:palette.surface, borderRadius:24},
  profileLabel:{fontFamily:fonts.strong, color:palette.lavender, fontSize:13},
  childOptions:{flexDirection:'row', gap:8, paddingBottom:14},
  childOption:{justifyContent:'center', minHeight:44, paddingHorizontal:15, paddingVertical:7, borderWidth:1, borderColor:'#CFC6D7', borderRadius:22, backgroundColor:palette.surface},
  currentOption:{borderColor:palette.lavender, backgroundColor:palette.lavender},
  childName:{fontFamily:fonts.strong, fontSize:14, color:palette.lavender},
  currentName:{color:palette.ivory},
  greeting:{marginBottom:14, gap:2},
  title:{fontFamily:fonts.heading, color:palette.charcoal, fontSize:34, lineHeight:43, letterSpacing:-1.8},
  titleWide:{fontSize:44, lineHeight:56, letterSpacing:-2.15},
  age:{fontFamily:fonts.body, fontSize:14, lineHeight:21, color:palette.muted},
  hero:{backgroundColor:palette.lavender, borderRadius:20, overflow:'hidden'},
  heroWide:{flexDirection:'row-reverse', alignItems:'stretch', minHeight:208},
  artPanel:{height:146, width:'100%', overflow:'hidden', backgroundColor:palette.blush},
  artWide:{height:'auto', width:'45%', minHeight:208},
  art:{width:'100%', height:'100%', position:'absolute'},
  stageCopy:{paddingVertical:18, paddingHorizontal:20, gap:5},
  stageWide:{flex:1, justifyContent:'center', paddingHorizontal:28, paddingVertical:24},
  stageLabel:{fontFamily:fonts.strong, fontSize:12, lineHeight:18, color:palette.blush},
  stageTitle:{fontFamily:fonts.heading, fontSize:26, lineHeight:33, letterSpacing:-.95, color:palette.ivory},
  stageTitleWide:{fontSize:34, lineHeight:43, letterSpacing:-1.3},
  stageSummary:{fontFamily:fonts.body, fontSize:14, lineHeight:21, maxWidth:480, color:palette.ivory},
  ask:{marginTop:11, minHeight:52, flexDirection:'row', alignItems:'center', paddingVertical:7, paddingHorizontal:12, gap:11, borderRadius:14, borderWidth:1, borderColor:'#CFC5D9', backgroundColor:palette.surface},
  askIcon:{width:34, height:34, alignItems:'center', justifyContent:'center', borderRadius:10, backgroundColor:palette.lavender},
  askLabel:{flex:1, fontFamily:fonts.strong, color:palette.lavender, fontSize:15, lineHeight:22},
  sectionHeading:{fontFamily:fonts.heading, fontSize:23, lineHeight:31, letterSpacing:-.8, color:palette.charcoal, marginTop:23, marginBottom:11},
  actions:{gap:9},
  actionsWide:{flexDirection:'row', alignItems:'stretch', gap:13},
  action:{minHeight:88, flexDirection:'row', alignItems:'center', padding:14, gap:11, borderWidth:1, borderColor:palette.line, borderRadius:16, backgroundColor:palette.surface},
  wideAction:{flex:1, alignItems:'flex-start', justifyContent:'flex-start', flexDirection:'column', padding:19, gap:12},
  primaryAction:{backgroundColor:palette.salmon, borderColor:palette.salmon},
  actionIcon:{width:38, height:38, borderRadius:12, backgroundColor:palette.tint, alignItems:'center', justifyContent:'center'},
  primaryIcon:{backgroundColor:'#F7D3C6'},
  actionCopy:{flex:1, alignSelf:'stretch', justifyContent:'center', gap:3},
  actionTitle:{fontFamily:fonts.heading, color:palette.charcoal, fontSize:16, lineHeight:22, letterSpacing:-.35},
  detail:{fontFamily:fonts.body, color:palette.muted, fontSize:14, lineHeight:21},
  primaryDetail:{color:'#40363C'},
  actionArrow:{alignSelf:'center'},
  actionHitArea:{position:'absolute', top:0, right:0, bottom:0, left:0, borderRadius:16},
  actionHighlight:{backgroundColor:'rgba(81,68,119,0.12)'},
  desktopArrow:{alignSelf:'flex-end'},
  next:{marginTop:20, padding:18, gap:7, borderRadius:16, backgroundColor:palette.tint},
  nextHeader:{flexDirection:'row', alignItems:'center', gap:7},
  nextLabel:{fontFamily:fonts.strong, fontSize:13, lineHeight:19, color:palette.lavender, flexShrink:1},
  nextText:{gap:3},
  nextTitle:{fontFamily:fonts.heading, color:palette.charcoal, fontSize:19, lineHeight:26, letterSpacing:-.5},
  explore:{alignSelf:'flex-start', flexDirection:'row', alignItems:'center', gap:7, minHeight:44, paddingHorizontal:1},
  exploreText:{color:palette.lavender, fontFamily:fonts.strong, fontSize:14, lineHeight:20, flexShrink:1},
  pressed:{opacity:.78},
});
