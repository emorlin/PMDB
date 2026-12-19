import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getMovieDetails, posterUrl } from '../lib/tmdb'
import type { Movie } from '../types/movie'

interface Props {
  movies: Movie[]
  emptyMessage?: string
}

export default function PosterGrid({ movies, emptyMessage = 'Inga filmer matchar filtret.' }: Props) {
  const navigate = useNavigate()
  const [posters, setPosters] = useState<Record<string, string | null>>({})

  useEffect(() => {
    let cancelled = false
    setPosters({})
    Promise.all(
      movies.map(async (m) => {
        if (m.is_manual) return [m.id, m.poster_url] as const
        if (m.tmdb_id == null) return [m.id, null] as const
        try {
          const d = await getMovieDetails(m.tmdb_id)
          return [m.id, posterUrl(d.poster_path)] as const
        } catch {
          return [m.id, null] as const
        }
      }),
    ).then((entries) => {
      if (cancelled) return
      setPosters(Object.fromEntries(entries))
    })
    return () => {
      cancelled = true
    }
  }, [movies])

  if (movies.length === 0) {
    return (
      <div className="text-center text-text-muted text-sm py-10 flex-1">{emptyMessage}</div>
    )
  }

  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 flex-1">
      {movies.map((m) => (
        <li key={m.id}>
          <button onClick={() => navigate(`/movie/${m.id}`)} className="w-full text-left" title={m.title}>
            <div className="aspect-2/3 bg-surface-2 border border-border rounded-md overflow-hidden flex items-center justify-center">
              {posters[m.id] ? (
                <img src={posters[m.id]!} alt={m.title} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs text-text-muted text-center px-1">Ingen poster</span>
              )}
            </div>
            <div className="text-xs mt-1 truncate text-text-muted">{m.title}</div>
          </button>
        </li>
      ))}
    </ul>
  )
}
