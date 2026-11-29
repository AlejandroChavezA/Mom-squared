import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { loadCatalog } from './catalog';
import JobSearch from './JobSearch';
import JobFit from './JobFit';
import { jobFitSummary } from './job-fit-draft.js';

export default function Employment({ selectedJob, onEvaluate, onBack }) {
  const [catalog, setCatalog] = useState({ jobs: [], loading: true, partial: false, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [drafts, setDrafts] = useState({});
  const summaries = useMemo(() => Object.fromEntries(
    Object.entries(drafts).map(([id, draft]) => [id, jobFitSummary(draft)])
  ), [drafts]);

  useEffect(() => {
    const controller = new AbortController();
    setCatalog(previous => ({ ...previous, loading: true, error: '' }));
    loadCatalog(controller.signal).then(result => {
      if (!controller.signal.aborted) setCatalog({ ...result, loading: false, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog(previous => ({
        ...previous, loading: false, error: 'No pudimos actualizar las vacantes. Revisa tu conexión y vuelve a consultar.',
      }));
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <>
      <View style={{ flex: 1, display: selectedJob ? 'none' : 'flex' }}>
        <JobSearch catalog={catalog} summaries={summaries} onEvaluate={onEvaluate}
          onReload={() => setAttempt(value => value + 1)} onBack={onBack} />
      </View>
      {selectedJob && (
        <JobFit key={selectedJob.id} job={selectedJob} draft={drafts[selectedJob.id]}
          onDraftChange={draft => setDrafts(previous => ({ ...previous, [selectedJob.id]: draft }))}
          onBack={onBack} />
      )}
    </>
  );
}
