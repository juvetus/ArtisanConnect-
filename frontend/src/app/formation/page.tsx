'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/language-context';

export default function TrainingPage() {
  const { language } = useLanguage();
  const en = language === 'en';
  const { data, error, isLoading } = useSWR('training-videos', api.trainingVideos);
  const [playing, setPlaying] = useState<string | null>(null);

  return <div className="space-y-8">
    <header className="rounded-2xl bg-stone-900 px-6 py-10 text-white sm:px-10">
      <p className="text-sm font-semibold uppercase tracking-wide text-amber-300">{en ? 'Learn at your own pace' : 'Apprenez à votre rythme'}</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{en ? 'ArtisanConnect video tutorials' : 'Tutoriels vidéo ArtisanConnect'}</h1>
      <p className="mt-3 max-w-2xl text-stone-200">{en ? 'Discover how to use the platform, step by step.' : 'Découvrez comment utiliser la plateforme, étape par étape.'}</p>
    </header>
    <section aria-labelledby="training-list-title" className="space-y-4">
      <div>
        <h2 id="training-list-title" className="text-2xl font-semibold">{en ? 'Available tutorials' : 'Les tutoriels disponibles'}</h2>
        <p className="mt-1 text-sm text-stone-600">{en ? 'The YouTube player loads only when you choose to play a video.' : 'Le lecteur YouTube se charge uniquement lorsque vous choisissez de lire une vidéo.'}</p>
      </div>
      {isLoading && <p className="text-stone-600">{en ? 'Loading tutorials…' : 'Chargement des tutoriels…'}</p>}
      {error && <p role="alert" className="rounded-md bg-red-50 p-4 text-red-700">{en ? 'Unable to load tutorials. Please try again later.' : 'Impossible de charger les tutoriels. Réessayez plus tard.'}</p>}
      {data?.length === 0 && <p className="rounded-lg border border-stone-200 bg-white p-5 text-stone-600">{en ? 'No tutorials have been published yet.' : 'Aucun tutoriel publié pour le moment.'}</p>}
      {data && data.length > 0 && <div className="grid gap-5 md:grid-cols-2">
        {data.map((video) => <article key={video.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          {playing === video.id ? <iframe
            className="aspect-video w-full bg-stone-900"
            src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}`}
            title={video.title}
            allow="encrypted-media; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          /> : <button type="button" onClick={() => setPlaying(video.id)} className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-stone-800 px-5 text-white hover:bg-stone-700">
            <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-600 text-xl">▶</span>
            <span className="font-medium">{en ? 'Load YouTube video' : 'Charger la vidéo YouTube'}</span>
            <span className="text-sm text-stone-300">{video.title}</span>
          </button>}
          <div className="space-y-3 p-5">
            <h3 className="text-lg font-semibold">{video.title}</h3>
            {video.description && <p className="whitespace-pre-wrap text-sm leading-6 text-stone-600">{video.description}</p>}
            <a href={`https://www.youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium text-amber-800 underline">{en ? 'Watch on YouTube' : 'Voir sur YouTube'}</a>
          </div>
        </article>)}
      </div>}
    </section>
  </div>;
}
