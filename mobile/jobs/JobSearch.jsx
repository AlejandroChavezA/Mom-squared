import React, { useMemo, useRef, useState } from 'react';
import { FlatList, Image, Keyboard, StyleSheet, Text, View } from 'react-native';
import { filterJobs, jobSearchLinks } from '../../extras/jobs-search.js';
import { Button, Card, Copy, Field, Heading, Source, Status, ui } from '../activities/controls.jsx';
import { fonts, palette, surfaces } from '../theme.js';

const emptyFilters = { query: '', location: '', mode: '', schedule: '' };
const modes = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' };
const schedules = { part: 'Medio tiempo', full: 'Tiempo completo' };
const pageSize = 8;

function Choices({ label, options, value, onChange }) {
  return (
    <View style={ui.fieldBox}>
      <Text style={ui.label}>{label}</Text>
      <View style={ui.rows}>
        {Object.entries({ '': 'Todas', ...options }).map(([key, name]) => (
          <Button key={key} selected={value === key}
            label={key ? name : 'Todas las opciones de ' + label.toLowerCase()}
            onPress={() => onChange(key)}>
            {name}
          </Button>
        ))}
      </View>
    </View>
  );
}

function JobCard({ job, summary, onEvaluate }) {
  return (
    <View style={styles.cardSpace}>
      <Card>
        <Text style={styles.company}>{job.company || 'Empresa sin publicar'}</Text>
        <Heading>{job.title}</Heading>
        <View style={ui.stack}>
          <Copy>{job.location || 'Ubicación sin publicar'}</Copy>
          <Copy muted>{[modes[job.mode] || 'Modalidad sin publicar',
            schedules[job.schedule] || 'Jornada sin publicar'].join(' · ')}</Copy>
        </View>
        <View style={ui.rows}>
          <Button onPress={() => onEvaluate(job)}>Evaluar guardería y sueldo</Button>
          <Source url={job.url}>Ver anuncio original</Source>
        </View>
        {!!summary && <Text style={styles.summary}>{summary}</Text>}
      </Card>
    </View>
  );
}

export default function JobSearch({
  onBack, onEvaluate, summaries = {}, catalog, onReload,
}) {
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [limit, setLimit] = useState(pageSize);
  const list = useRef(null);
  const resultsTop = useRef(0);
  const { jobs, loading, partial, error } = catalog;
  const matches = useMemo(() => filterJobs(jobs, filters), [jobs, filters]);
  const links = useMemo(() => jobSearchLinks(filters), [filters]);

  function change(name, value) {
    setDraft((previous) => ({ ...previous, [name]: value }));
  }

  function apply(next) {
    Keyboard.dismiss();
    const applied = { ...next, query: next.query.trim(), location: next.location.trim() };
    setFilters(applied);
    setDraft(applied);
    setLimit(pageSize);
    list.current?.scrollToOffset({ offset: Math.max(0, resultsTop.current - 12), animated: false });
  }

  let resultText = matches.length === 1 ? '1 vacante encontrada.' : matches.length + ' vacantes encontradas.';
  if (matches.length > limit) resultText += ' Mostrando ' + limit + '.';
  if (!matches.length && jobs.length) {
    resultText = 'Ninguna vacante coincide con estos filtros. Prueba otra palabra o amplía la ubicación.';
  } else if (!jobs.length) {
    resultText = loading ? 'Consultando vacantes…' : error ? '' : 'Sin vacantes publicadas en las fuentes consultadas.';
  }
  const header = (
    <View style={styles.header}>
      <View style={styles.nav}>
        <Button kind="quiet" onPress={onBack}>‹ Volver a Mom²</Button>
        <Text style={styles.brand}>ENCAJE</Text>
      </View>
      <View style={styles.hero}>
        <View style={styles.heroCopy}>
          <Text accessibilityRole="header" style={styles.title}>Volver al trabajo</Text>
          <Text style={styles.intro}>Explora vacantes en México para retomar tu carrera después de la maternidad.</Text>
        </View>
        <Image accessible={false} source={require('../../hero.jpg')} style={styles.photo} resizeMode="cover" />
      </View>
      <Card>
        <Heading>Buscar vacantes</Heading>
        <Field label="Puesto o palabra clave" placeholder="Ej. Atención a clientes" maxLength={160}
          returnKeyType="search" value={draft.query} onChangeText={(v) => change('query', v)}
          onSubmitEditing={() => apply(draft)} />
        <Field label="Ciudad o estado" placeholder="Todo México" maxLength={120}
          returnKeyType="search" value={draft.location} onChangeText={(v) => change('location', v)}
          onSubmitEditing={() => apply(draft)} />
        <Choices label="Modalidad" options={modes} value={draft.mode} onChange={(v) => change('mode', v)} />
        <Choices label="Jornada" options={schedules} value={draft.schedule} onChange={(v) => change('schedule', v)} />
        <View style={ui.rows}>
          <Button kind="primary" onPress={() => apply(draft)}>Buscar vacantes</Button>
          <Button kind="quiet" onPress={() => apply(emptyFilters)}>Limpiar filtros</Button>
        </View>
      </Card>
      <View style={styles.program}>
        <Heading>Programa de regreso con Luzz</Heading>
        <Copy muted>Registra tu perfil para que Luzz te considere en proyectos con mentoría para mamás que retoman su carrera.</Copy>
        <Source url="https://luzz.mx/vacantes-para-mamas/">Conocer Luzz</Source>
      </View>
      <View style={ui.stack} onLayout={({ nativeEvent }) => { resultsTop.current = nativeEvent.layout.y; }}>
        <Heading>Vacantes</Heading>
        <Status>{resultText}</Status>
        {loading && jobs.length > 0 && <Status>Actualizando vacantes…</Status>}
        {!!error && <Status>{error}</Status>}
        {partial && <Status>Los resultados de algunas fuentes están incompletos.</Status>}
        {(error || partial) && !loading ? <Button onPress={onReload}>Volver a consultar</Button> : null}
      </View>
    </View>
  );
  const footer = (
    <View style={styles.footer}>
      {matches.length > limit && (
        <Button onPress={() => setLimit((previous) => previous + pageSize)}>Ver más vacantes</Button>
      )}
      <Card>
        <Heading>Buscar en otros portales</Heading>
        {links.map(({ url, label }) => <Source key={label} url={url}>{label}</Source>)}
      </Card>
    </View>
  );
  return (
    <FlatList ref={list} style={styles.screen} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" data={matches.slice(0, limit)} keyExtractor={(job) => job.id}
      ListHeaderComponent={header} ListFooterComponent={footer}
      renderItem={({ item }) => <JobCard job={item} summary={summaries[item.id]} onEvaluate={onEvaluate} />} />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.ivory },
  content: { width: '100%', maxWidth: 740, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 32 },
  header: { gap: 16, paddingTop: 8, paddingBottom: 14 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  brand: { color: palette.plum, fontFamily: fonts.strong, letterSpacing: 1.4, fontSize: 13 },
  hero: { ...surfaces.feature, flexDirection: 'row', overflow: 'hidden', backgroundColor: palette.blush },
  heroCopy: { flex: 1, minWidth: 0, gap: 8, padding: 20, justifyContent: 'center' },
  title: { fontFamily: fonts.heading, color: palette.plum, fontSize: 30, lineHeight: 36, letterSpacing: -1.2 },
  intro: { fontFamily: fonts.body, color: palette.charcoal, fontSize: 15, lineHeight: 22 },
  photo: { width: '33%', height: '100%', minHeight: 140 },
  program: { ...surfaces.card, gap: 8, padding: 20, backgroundColor: palette.tint },
  company: { fontFamily: fonts.strong, color: palette.muted, fontSize: 14 },
  cardSpace: { paddingBottom: 14 },
  summary: { color: palette.plum, fontFamily: fonts.strong, fontSize: 14, lineHeight: 21 },
  footer: { gap: 16, paddingTop: 4 },
});
