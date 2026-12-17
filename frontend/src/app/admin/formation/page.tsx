'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import type { TrainingVideo, TrainingVideoInput } from '@/lib/types';

const emptyForm = (): TrainingVideoInput => ({ title: '', description: '', youtubeUrl: '', published: false });

export default function AdminTrainingPage() {
  const { user, ready } = useAuth();
  const { language } = useLanguage();
  const en = language === 'en';
  const allowed = ready && user?.role === 'admin';
  const { data, error: loadError, mutate } = useSWR(allowed ? 'admin-training-videos' : null, api.adminTrainingVideos);
  const [form, setForm] = useState<TrainingVideoInput>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  function edit(video: TrainingVideo) {
    setEditing(video.id);
    setForm({ title: video.title, description: video.description, youtubeUrl: `https://www.youtube.com/watch?v=${video.youtubeId}`, published: video.published });
    setError(''); setMessage('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      if (editing) await api.updateTrainingVideo(editing, form);
      else await api.createTrainingVideo(form);
      setForm(emptyForm()); setEditing(null);
      setMessage(en ? 'Tutorial saved.' : 'Tutoriel enregistré.');
      await mutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Unable to save the tutorial.' : 'Impossible d’enregistrer le tutoriel.'));
    } finally { setBusy(false); }
  }

  async function remove(video: TrainingVideo) {
    if (!window.confirm(en ? 'Remove this tutorial from ArtisanConnect? The YouTube video will not be deleted.' : 'Retirer ce tutoriel d’ArtisanConnect ? La vidéo YouTube ne sera pas supprimée.')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await api.deleteTrainingVideo(video.id);
      if (editing === video.id) { setEditing(null); setForm(emptyForm()); }
      setMessage(en ? 'Tutorial removed.' : 'Tutoriel retiré.');
      await mutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? 'Unable to remove the tutorial.' : 'Impossible de retirer le tutoriel.'));
    } finally { setBusy(false); }
  }

  if (!ready) return <p>{en ? 'Loading…' : 'Chargement…'}</p>;
  if (!allowed) return <p>{en ? 'Administrator access required.' : 'Accès réservé à l’administration.'}</p>;

  return <div className="mx-auto max-w-4xl space-y-6">
    <header>
      <h1 className="text-3xl font-semibold">{en ? 'Manage video tutorials' : 'Gérer les tutoriels vidéo'}</h1>
      <p className="mt-2 text-stone-600">{en ? 'First publish your video on YouTube, then add its link here. Drafts are not visible to the public.' : 'Publiez d’abord votre vidéo sur YouTube, puis ajoutez son lien ici. Les brouillons ne sont pas visibles du public.'}</p>
      <Link href="/formation" className="mt-2 inline-block text-sm text-amber-800 underline">{en ? 'View the public page' : 'Voir la page publique'}</Link>
    </header>
    {(error || loadError) && <p role="alert" className="rounded-md bg-red-50 p-4 text-red-700">{error || loadError?.message}</p>}
    {message && <p role="status" className="rounded-md bg-green-50 p-4 text-green-800">{message}</p>}
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
      <h2 className="text-xl font-semibold">{editing ? (en ? 'Edit tutorial' : 'Modifier le tutoriel') : (en ? 'Add a tutorial' : 'Ajouter un tutoriel')}</h2>
      <label className="block text-sm">{en ? 'Title' : 'Titre'}<input disabled={busy} required maxLength={200} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="field mt-1" /></label>
      <label className="block text-sm">{en ? 'Description' : 'Description'}<textarea disabled={busy} maxLength={2000} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="field mt-1" /></label>
      <label className="block text-sm">{en ? 'YouTube video link' : 'Lien de la vidéo YouTube'}<input disabled={busy} required type="url" maxLength={2000} placeholder="https://www.youtube.com/watch?v=…" value={form.youtubeUrl} onChange={(event) => setForm({ ...form, youtubeUrl: event.target.value })} className="field mt-1" /></label>
      <p className="text-xs text-stone-600">{en ? 'Use a link to a YouTube video or Short. The video must allow embedding to play here; otherwise visitors can open it on YouTube.' : 'Utilisez le lien d’une vidéo ou d’un Short YouTube. La vidéo doit autoriser l’intégration pour être lue ici ; sinon, les visiteurs pourront l’ouvrir sur YouTube.'}</p>
      <label className="flex items-start gap-2 text-sm"><input disabled={busy} type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })} />{en ? 'Publish on the public tutorials page' : 'Publier sur la page publique des tutoriels'}</label>
      <div className="flex gap-3">
        <button disabled={busy} className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{en ? 'Save' : 'Enregistrer'}</button>
        {editing && <button type="button" disabled={busy} onClick={() => { setEditing(null); setForm(emptyForm()); setError(''); }} className="rounded-md border border-stone-300 px-4 py-2 text-sm disabled:opacity-50">{en ? 'Cancel' : 'Annuler'}</button>}
      </div>
    </form>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{en ? 'Your tutorials' : 'Vos tutoriels'}</h2>
      {!data && !loadError && <p>{en ? 'Loading…' : 'Chargement…'}</p>}
      {data?.length === 0 && <p className="text-stone-600">{en ? 'No tutorials yet.' : 'Aucun tutoriel pour le moment.'}</p>}
      {data?.map((video) => <article key={video.id} className="space-y-2 rounded-lg border border-stone-200 bg-white p-4">
        <h3 className="font-semibold">{video.title} <span className="text-sm font-normal text-stone-600">— {video.published ? (en ? 'Published' : 'Publié') : (en ? 'Draft' : 'Brouillon')}</span></h3>
        {video.description && <p className="whitespace-pre-wrap text-sm text-stone-600">{video.description}</p>}
        <a href={`https://www.youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noopener noreferrer" className="text-sm text-amber-800 underline">{en ? 'Open on YouTube' : 'Ouvrir sur YouTube'}</a>
        <div className="flex gap-4 text-sm">
          <button type="button" disabled={busy} onClick={() => edit(video)} className="text-amber-800 underline disabled:opacity-50">{en ? 'Edit' : 'Modifier'}</button>
          <button type="button" disabled={busy} onClick={() => void remove(video)} className="text-red-700 underline disabled:opacity-50">{en ? 'Remove' : 'Retirer'}</button>
        </div>
      </article>)}
    </section>
  </div>;
}
