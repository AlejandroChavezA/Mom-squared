import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import directory from '../../extras/daycares-imss.json';
import { matchDaycares } from '../../extras/daycare-directory.js';
import { evaluateJobFit } from '../../extras/job-fit.js';
import { jobMapLinks } from '../../extras/jobs-search.js';
import { Button, Card, Copy, Field, Heading, Source, Status, ui } from '../activities/controls';
import { fonts, palette, surfaces } from '../theme';
import { daycareKey, editFitField, initialFitDraft, selectFitDaycare } from './job-fit-draft.js';

const pageSize = 4;
const times = [
  ['jobStart', 'Entrada al trabajo'], ['jobEnd', 'Salida del trabajo'],
  ['careOpen', 'Apertura de la guardería'], ['careClose', 'Cierre de la guardería'],
];
const durations = [
  ['commuteMinutes', 'Traslado por sentido (min)'],
  ['dropoffMinutes', 'Tiempo para dejarle (min)'], ['pickupMinutes', 'Tiempo para recogerle (min)'],
];
const amounts = [
  ['netPay', 'Sueldo neto al mes'], ['careCost', 'Costo mensual de guardería'],
  ['transportCost', 'Gasto mensual de transporte'], ['target', '¿Cuánto necesitas que te quede al mes?'],
];
const recheckLabels = {
  commuteMinutes: 'el traslado', transportCost: 'el gasto de transporte', careCost: 'el costo de guardería',
  dropoffMinutes: 'el tiempo de entrega', pickupMinutes: 'el tiempo de recogida',
  careOpen: 'la apertura', careClose: 'el cierre',
};
const states = {
  fits: 'Compatible', conflict: 'Hay una diferencia', invalid: 'Revisa los datos', unknown: 'Por confirmar',
};

function searchable(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function DaycarePicker({ job, selected, onSelect }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const local = useMemo(() => matchDaycares(directory.rows, job.location || '', job.postalCode),
    [job.location, job.postalCode]);
  const matches = useMemo(() => {
    const words = searchable(query).split(/\s+/).filter(Boolean);
    if (!words.length) return local;
    return local.filter(site => {
      const text = searchable(site.name + ' ' + site.address);
      return words.every(word => text.includes(word));
    });
  }, [query, local]);

  if (!local.length) return <Copy muted>El directorio del IMSS no tiene coincidencias para la ubicación publicada. Puedes escribir la guardería que elegiste.</Copy>;
  const chosen = local.find(site => daycareKey(site) === selected);
  const lastPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const current = Math.min(page, lastPage);
  const choose = (site) => {
    onSelect(site);
    setExpanded(false);
    setQuery('');
    setPage(0);
  };
  return (
    <View style={ui.stack}>
      {chosen && <Copy>{chosen.name}{chosen.samePostalCode ? ' · Mismo código postal' : ''}</Copy>}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        onPress={() => setExpanded(previous => !previous)}
        style={({ pressed }) => [ui.btn, ui.secondary, pressed && ui.pressed]}>
        <Text style={ui.buttonText}>{expanded ? 'Cerrar directorio' : chosen ? 'Cambiar guardería del IMSS' : 'Elegir guardería del IMSS'}</Text>
      </Pressable>
      {expanded && <View style={styles.directory}>
        <Copy muted>Primero aparecen las sedes que comparten código postal con el trabajo. Confirma el trayecto en el mapa.</Copy>
        <Field label="Buscar por nombre, colonia o código postal" value={query} onChangeText={value => {
          setQuery(value);
          setPage(0);
        }} autoCorrect={false} />
        <Status>{matches.length ? matches.length + (matches.length === 1 ? ' opción en la zona.' : ' opciones en la zona.') : 'Ninguna coincidencia. Prueba otra colonia o escribe una guardería.'}</Status>
        {matches.slice(current * pageSize, (current + 1) * pageSize).map(site => {
          const key = daycareKey(site);
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: selected === key }}
              accessibilityLabel={[site.name, site.address, site.samePostalCode && 'Mismo código postal', site.open && site.close && (site.open + ' a ' + site.close)].filter(Boolean).join('. ')}
              onPress={() => choose(site)} style={({ pressed }) => [
                styles.choice, selected === key && styles.chosen, pressed && ui.pressed,
              ]}>
              <Text style={ui.label}>{site.name}</Text>
              <Text style={ui.hint}>{site.address}</Text>
              <Text style={styles.directoryDetail}>
                {[site.samePostalCode && 'Mismo código postal', site.open && site.close && (site.open + ' a ' + site.close)].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          );
        })}
        {lastPage > 0 && <View style={ui.rows}>
          <Button label="Página anterior de guarderías" disabled={!current} onPress={() => setPage(current - 1)}>Anterior</Button>
          <Copy muted>{current + 1} de {lastPage + 1}</Copy>
          <Button label="Página siguiente de guarderías" disabled={current === lastPage} onPress={() => setPage(current + 1)}>Siguiente</Button>
        </View>}
        {chosen && <Button kind="quiet" onPress={() => choose(null)}>Escribir otra guardería</Button>}
      </View>}
    </View>
  );
}

function Result({ title, result }) {
  return (
    <View style={[styles.outcome, result.status === 'fits' && styles.match, result.status === 'conflict' && styles.conflict]}>
      <Text style={ui.label}>{title} · {states[result.status]}</Text>
      <Copy>{result.message}</Copy>
    </View>
  );
}

export default function JobFit({ job, draft, onDraftChange, onBack }) {
  const [recheck, setRecheck] = useState([]);
  const fields = initialFitDraft(job, draft);
  const { time, money } = evaluateJobFit(fields);
  const { nearbyUrl, directionsUrl } = jobMapLinks({ ...fields, location: job.location || '' });
  const apply = ({ fields: next, cleared }) => {
    setRecheck(previous => Array.from(new Set([...previous, ...cleared])).filter(name => next[name] === ''));
    onDraftChange(next);
  };
  const edit = (name, value) => apply(editFitField(fields, name, value));

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[ui.page, styles.page]}>
      <Button kind="quiet" onPress={onBack}>‹ Volver a las vacantes</Button>
      <View style={ui.stack}>
        <Text accessibilityRole="header" style={ui.title}>Evaluar guardería y sueldo</Text>
        <Text style={ui.label}>{job.title}</Text>
        <Copy muted>{[job.company, job.location].filter(Boolean).join(' · ')}</Copy>
      </View>
      <Card>
        <Heading>Sede y guardería</Heading>
        <Field label="Dirección de la sede de trabajo" value={fields.workplace} onChangeText={text => edit('workplace', text)}
          placeholder="Calle, número y ciudad" maxLength={240} />
        <DaycarePicker key={job.id} job={job} selected={fields.selectedDaycare}
          onSelect={site => apply(selectFitDaycare(fields, site))} />
        <Field label="Nombre y dirección de la guardería" value={fields.daycare} onChangeText={text => edit('daycare', text)}
          placeholder="Guardería, calle y ciudad" maxLength={240} />
        {!fields.workplace.trim() && <Copy muted>{job.location
          ? 'El mapa usa la ubicación publicada. Agrega la dirección de la sede para consultar el trayecto.'
          : 'Agrega la dirección de la sede para buscar opciones en el mapa.'}</Copy>}
        {nearbyUrl && <Source url={nearbyUrl}>Buscar guarderías en el mapa</Source>}
        {directionsUrl && <Source url={directionsUrl}>Ver trayecto entre guardería y trabajo</Source>}
        <Copy muted>Confirma con la guardería el cupo y los días de servicio.</Copy>
        <Source url="https://www.imss.gob.mx/servicios/guarderias">Consultar el directorio del IMSS</Source>
      </Card>
      {recheck.length > 0 && <Status>{'Cambió la ubicación. Vuelve a indicar ' + recheck.map(name => recheckLabels[name]).join(', ') + '.'}</Status>}
      <Card>
        <Heading>Horario y traslado</Heading>
        <Copy muted>Compara un turno a la vez. Escribe la hora en formato de 24 horas. Si la salida es más temprana que la entrada, se cuenta al día siguiente.</Copy>
        {times.map(([name, label]) => <Field key={name} label={label} placeholder="HH:MM" value={fields[name]}
          onChangeText={text => edit(name, text)} maxLength={5} autoCapitalize="none" autoCorrect={false} />)}
        {durations.map(([name, label]) => <Field key={name} label={label} value={fields[name]}
          keyboardType="number-pad" inputMode="numeric" onChangeText={text => edit(name, text)} />)}
      </Card>
      <Card>
        <Heading>Sueldo y gastos mensuales</Heading>
        <Copy muted>Usa pesos mexicanos. Si un servicio es gratuito, escribe 0. Deja pendiente cualquier importe que falte confirmar.</Copy>
        {amounts.map(([name, label]) => <Field key={name} label={label} value={fields[name]}
          keyboardType="decimal-pad" inputMode="decimal" onChangeText={text => edit(name, text.replace(',', '.'))} />)}
      </Card>
      <Heading>Tu evaluación</Heading>
      <Result title="Horario" result={time} />
      <Result title="Ingreso disponible" result={money} />
      <Button kind="primary" onPress={onBack}>Volver a las vacantes</Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { alignSelf: 'center', width: '100%', maxWidth: 700 },
  directory: { gap: 10, paddingTop: 8 },
  choice: { ...surfaces.inset, padding: 14, minHeight: 48, gap: 5, borderWidth: 1,
    borderColor: palette.line, backgroundColor: palette.ivory },
  chosen: { backgroundColor: palette.tint, borderColor: palette.lavender },
  directoryDetail: { color: palette.lavender, fontFamily: fonts.strong, fontSize: 13 },
  outcome: { ...surfaces.card, gap: 8, padding: 18 },
  match: { backgroundColor: palette.tint },
  conflict: { backgroundColor: palette.blush },
});
