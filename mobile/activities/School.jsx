import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';
import {
  analyzeNotice,
  confirmNotice,
  emptyNotices,
  familyDraft,
  localDay,
  reviewNotice,
  validDay,
} from '../../school/notices.js';
import { checklistFor, localId } from './checklists.js';
import { backendURL } from '../backend.js';
import { Button, Card, Copy, Field, Heading, Source, Status, ui, updateGrowth } from './controls.jsx';

export function Checklist({ action, stage, member, onUpdate }) {
  const { key, title, level, initial } = checklistFor(action, stage?.id);
  const items = member.growth?.checklists?.[key] || initial;
  const [edit, setEdit] = useState(null);
  const [draft, setDraft] = useState('');
  function change(fn) {
    updateGrowth(onUpdate, (g) => ({
      ...g,
      checklists: { ...g.checklists, [key]: fn(g.checklists?.[key] || initial) },
    }));
  }
  function save() {
    const label = draft.trim();
    if (!label) return;
    const newItem = { id: localId(), text: label, done: false };
    change((list) =>
      edit ? list.map((i) => (i.id === edit ? { ...i, text: label } : i)) : [...list, newItem]
    );
    setEdit(null);
    setDraft('');
  }
  const isSchool = ['preescolar', 'escuela'].includes(action);
  return (
    <>
      <Card>
        <Heading>{title}</Heading>
        <Copy muted>
          {items.filter((i) => i.done).length} de {items.length} pasos listos para{' '}
          {member.profile.childName}.
        </Copy>
        {items.map((item) => (
          <View key={item.id} style={ui.divider}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.done }}
              accessibilityLabel={item.text}
              onPress={() =>
                change((list) => list.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))
              }
              style={[ui.rows, { minHeight: 44 }]}
            >
              <Text style={ui.label} accessibilityElementsHidden>
                {item.done ? '☑' : '☐'}
              </Text>
              <Text style={[ui.text, { flex: 1 }, item.done && ui.checked]}>{item.text}</Text>
            </Pressable>
            <View style={ui.rows}>
              <Button
                kind="quiet"
                label={'Editar ' + item.text}
                onPress={() => {
                  setEdit(item.id);
                  setDraft(item.text);
                }}
              >
                Editar paso
              </Button>
              <Button
                kind="quiet"
                label={'Quitar ' + item.text}
                onPress={() => {
                  change((list) => list.filter((i) => i.id !== item.id));
                  if (edit === item.id) {
                    setEdit(null);
                    setDraft('');
                  }
                }}
              >
                Quitar
              </Button>
            </View>
          </View>
        ))}
        <Field
          label={edit ? 'Editar este paso' : 'Un paso que queremos agregar'}
          value={draft}
          maxLength={180}
          onChangeText={setDraft}
        />
        <View style={ui.rows}>
          <Button kind="primary" disabled={!draft.trim()} onPress={save}>
            {edit ? 'Guardar cambio' : 'Agregar paso'}
          </Button>
          {edit && (
            <Button
              kind="quiet"
              onPress={() => {
                setEdit(null);
                setDraft('');
              }}
            >
              Cancelar edición
            </Button>
          )}
        </View>
      </Card>
      {isSchool && (
        <Card>
          <Heading>Escuelas en Chihuahua</Heading>
          {level === 'adolescencia' ? (
            <Copy>
              Pregunta a cada plantel de educación media superior por su proceso y sus fechas. Guarda aquí
              los pasos que te indiquen.
            </Copy>
          ) : (
            <>
              <Copy>
                Consulta la convocatoria del ciclo que le corresponda y confirma el grado con el plantel.
              </Copy>
              <Source url="https://www.chihuahua.gob.mx/prensa/amplia-educacion-proceso-de-preinscripciones-nivel-basico">
                Convocatoria de referencia 2026–2027
              </Source>
            </>
          )}
          <Source url="https://sie2.chihuahua.gob.mx/publico/">
            Localización de escuelas · SIE Chihuahua
          </Source>
        </Card>
      )}
    </>
  );
}

export function Notices({ member, childrenProfiles, onUpdate }) {
  const child = { id: member.id, name: member.profile.childName };
  const notices = member.growth?.schoolNotices || emptyNotices();
  const [text, setText] = useState('');
  const [draft, setDraft] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [replaceVersion, setReplaceVersion] = useState('');
  const pending = useRef(null);
  const url = backendURL();
  const canUseModel = url && (Platform.OS !== 'web' || globalThis.location?.origin === url);
  useEffect(
    () => () => {
      const job = pending.current;
      pending.current = null;
      job?.abort();
    },
    []
  );
  const review = draft ? reviewNotice(notices, draft) : null;
  function analyze(selection) {
    const next = analyzeNotice({
      text,
      child,
      children: childrenProfiles?.length ? childrenProfiles : [child],
      receivedOn: localDay(),
      source: 'texto',
      selection,
    });
    setFeedback(
      next.question
        ? 'El mensaje es una pregunta. Puedes guardar un aviso cuando la escuela lo confirme.'
        : !next.evidence
          ? 'Hace falta una indicación escolar en el mensaje.'
          : next.childMatch === 'other'
            ? 'El mensaje menciona a otro hijo. Selecciona su perfil para revisarlo.'
            : next.uncertain
              ? 'El mensaje contiene versiones distintas. Conserva la frase vigente y vuelve a revisar.'
              : 'Propuesta preparada con ' + next.mode + '.'
    );
    setReplaceVersion('');
    setDraft(next);
  }
  async function askModel() {
    pending.current?.abort();
    const job = new AbortController();
    pending.current = job;
    setFeedback('Interpretando el aviso…');
    const timeout = setTimeout(() => job.abort(), 18000);
    try {
      const response = await fetch(url + '/api/school/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: job.signal,
      });
      const selection = response.ok ? await response.json() : null;
      if (pending.current === job) analyze(selection);
    } catch {
      if (pending.current === job) analyze(null);
    } finally {
      clearTimeout(timeout);
      if (pending.current === job) pending.current = null;
    }
  }
  function cancelRequest() {
    pending.current?.abort();
    pending.current = null;
  }
  function save() {
    const options = { confirmedFor: child.id, replaceVersion, makeId: localId };
    const check = confirmNotice(notices, draft, options);
    if (check.status === 'saved') {
      updateGrowth(onUpdate, (g) => ({
        ...g,
        schoolNotices: confirmNotice(g.schoolNotices || emptyNotices(), draft, options).state,
      }));
      setDraft(null);
      setText('');
      setReplaceVersion('');
      setFeedback('Aviso confirmado para ' + child.name + '.');
    } else {
      setFeedback(
        check.status === 'duplicate'
          ? 'Este aviso ya está guardado.'
          : check.status === 'conflict'
            ? 'Revisa la versión anterior antes de reemplazarla.'
            : 'Revisa la fecha, la indicación y el perfil.'
      );
    }
  }
  return (
    <Card>
      <Heading>Avisos de la escuela</Heading>
      <Field
        label="Texto del aviso"
        multiline
        value={text}
        maxLength={5000}
        onChangeText={(v) => {
          cancelRequest();
          setText(v);
          setDraft(null);
          setFeedback('');
        }}
        placeholder={'Mañana la salida de ' + child.name + ' será por la puerta A.'}
      />
      <View style={ui.rows}>
        <Button
          onPress={() => {
            cancelRequest();
            analyze(null);
          }}
          disabled={!text.trim()}
        >
          Revisar aviso
        </Button>
        {!!canUseModel && (
          <Button onPress={askModel} disabled={!text.trim()}>
            Interpretar con alfre.si
          </Button>
        )}
      </View>
      {!!canUseModel && <Copy muted>Al elegir alfre.si, el texto del aviso se envía al servidor de Mom² para interpretarlo.</Copy>}
      {draft?.evidence && !draft.question && (
        <View style={ui.quote}>
          <Copy muted>Frase de origen</Copy>
          <Copy>“{draft.evidence}”</Copy>
          <Copy muted>Perfil seleccionado · {child.name}</Copy>
          <Field
            label="Fecha del aviso (AAAA-MM-DD)"
            value={draft.date}
            autoCapitalize="none"
            maxLength={10}
            onChangeText={(date) => {
              setDraft({ ...draft, date });
              setReplaceVersion('');
            }}
          />
          {draft.kind === 'salida' && <Copy>Puerta: {draft.gate || 'sin confirmar'}.</Copy>}
          {review.status === 'existing' && (
            <>
              <Copy>Ya guardaste para ese día: {review.action.instruction}</Copy>
              <Button
                selected={replaceVersion === review.action.documentId}
                onPress={() =>
                  setReplaceVersion(
                    replaceVersion === review.action.documentId ? '' : review.action.documentId
                  )
                }
              >
                Usar la nueva versión
              </Button>
            </>
          )}
          {review.status === 'duplicate' ? (
            <Copy>Este aviso ya está guardado.</Copy>
          ) : (
            <Button
              kind="primary"
              onPress={save}
              disabled={
                draft.uncertain ||
                draft.childMatch === 'other' ||
                !validDay(draft.date) ||
                (review.status === 'existing' && replaceVersion !== review.action.documentId)
              }
            >
              Confirmar aviso para {child.name}
            </Button>
          )}
        </View>
      )}
      <Status>{feedback}</Status>
      {[...notices.actions]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((a) => (
          <View key={a.id} style={ui.divider}>
            <Copy muted>
              {a.date} · Confirmado para {child.name}
            </Copy>
            <Copy>{a.instruction}</Copy>
            {notices.documents.filter((d) => d.actionId === a.id).length > 1 && (
              <Copy muted>
                {notices.documents.filter((d) => d.actionId === a.id).length} versiones guardadas.
              </Copy>
            )}
          </View>
        ))}
    </Card>
  );
}

export function Relay({ member }) {
  const child = { id: member.id, name: member.profile.childName };
  const notices = member.growth?.schoolNotices || emptyNotices();
  const [person, setPerson] = useState('');
  const [date, setDate] = useState(localDay());
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  function generate(mode) {
    const text = validDay(date) && familyDraft(notices.actions, { child, date, person, mode });
    setDraft(text || '');
    setStatus(
      text
        ? 'Revisa el borrador antes de compartirlo.'
        : 'Indica quién recoge y elige un día con un aviso confirmado.'
    );
  }
  async function share() {
    try {
      if (Platform.OS === 'web' && globalThis.navigator?.clipboard) {
        await globalThis.navigator.clipboard.writeText(draft);
        setStatus('Borrador copiado.');
      } else {
        const result = await Share.share({ message: draft });
        setStatus(
          result.action === Share.sharedAction
            ? 'Se abrió la opción de compartir.'
            : 'El borrador sigue aquí.'
        );
      }
    } catch {
      setStatus('Puedes seleccionar y copiar el texto del borrador.');
    }
  }
  return (
    <Card>
      <Heading>Preparar el relevo</Heading>
      <Copy muted>Reúne únicamente los avisos confirmados para {child.name} en la fecha que elijas.</Copy>
      <Field
        label="Quién recoge"
        value={person}
        onChangeText={(v) => {
          setPerson(v);
          setDraft('');
        }}
        maxLength={70}
      />
      <Field
        label="Fecha de recogida (AAAA-MM-DD)"
        value={date}
        onChangeText={(v) => {
          setDate(v);
          setDraft('');
        }}
        maxLength={10}
      />
      <View style={ui.rows}>
        <Button kind="primary" onPress={() => generate('relevo')}>
          Preparar relevo
        </Button>
        <Button onPress={() => generate('cuento')}>Contarlo como cuento</Button>
      </View>
      <Status>{status}</Status>
      {!!draft && (
        <>
          <Field
            multiline
            label="Borrador para revisar"
            value={draft}
            onChangeText={setDraft}
            maxLength={4000}
          />
          <Button onPress={share}>
            {Platform.OS === 'web' ? 'Copiar borrador' : 'Compartir borrador'}
          </Button>
        </>
      )}
    </Card>
  );
}
