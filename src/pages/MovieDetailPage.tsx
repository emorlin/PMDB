import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth, SignedIn } from '@clerk/clerk-react'
import { getMovie, deleteMovie, updateMovie, parseImdbRating } from '../lib/movies'
import { useMovies } from '../lib/movies-context'
import { getMovieDetails, posterUrl, type TmdbMovieDetails } from '../lib/tmdb'
import { listLocations } from '../lib/locations'
import MatchMovieModal from '../components/MatchMovieModal'
import type { Movie } from '../types/movie'
import type { Location } from '../types/location'

function formatRuntime(min: number | null) {
  if (!min) return '–'
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h}h ${m.toString().padStart(2, '0')}min`
}

// Importerade filmer utan TMDB-koppling ska matchas – manuellt tillagda
// finns inte på TMDB, så där vore en automatisk matchningsprompt bara i vägen.
function needsMatch(movie: Movie) {
  return movie.tmdb_id == null && !movie.is_manual
}

function toIntOrNull(value: string): number | null {
  const n = parseInt(value, 10)
  return Number.isFinite(n) ? n : null
}

export default function MovieDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { getToken, isSignedIn } = useAuth()
  const { movies: cachedMovies, updateMovieInCache, removeMovieFromCache } = useMovies()
  const [movie, setMovie] = useState<Movie | null>(null)
  const [tmdb, setTmdb] = useState<TmdbMovieDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editRating, setEditRating] = useState('')
  const [editLocationId, setEditLocationId] = useState('')
  const [locations, setLocations] = useState<Location[]>([])
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [showMatchModal, setShowMatchModal] = useState(false)
  // Extra redigerbara fält för manuella filmer (för TMDB-filmer kommer de från TMDB).
  const [editYear, setEditYear] = useState('')
  const [editRuntime, setEditRuntime] = useState('')
  const [editImdbRating, setEditImdbRating] = useState('')
  const [editDirector, setEditDirector] = useState('')
  const [editGenre, setEditGenre] = useState('')
  const [editPosterUrl, setEditPosterUrl] = useState('')
  const [editOverview, setEditOverview] = useState('')

  useEffect(() => {
    listLocations()
      .then(setLocations)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!id) return
    setError(null)
    setTmdb(null)

    // Filmen finns nästan alltid redan i den delade cachen (kom hit via en
    // rad i tabellen/rutnätet) – då slipper vi ett extra DB-anrop helt.
    // Faller tillbaka på ett eget anrop t.ex. vid en direktlänk innan
    // cachen hunnit laddas klart.
    const cached = cachedMovies.find((m) => m.id === id)
    if (cached) {
      setMovie(cached)
      setShowMatchModal(needsMatch(cached) && isSignedIn === true)
      setLoading(false)
      return
    }

    setLoading(true)
    getMovie(id)
      .then((m) => {
        setMovie(m)
        setShowMatchModal(needsMatch(m) && isSignedIn === true)
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (movie?.tmdb_id == null) {
      setTmdb(null)
      return
    }
    let cancelled = false
    getMovieDetails(movie.tmdb_id)
      .then((details) => {
        if (!cancelled) setTmdb(details)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [movie?.tmdb_id])

  async function handleDelete() {
    if (!movie) return
    if (!confirm(`Ta bort "${movie.title}" från samlingen?`)) return
    const token = await getToken()
    if (!token) return
    await deleteMovie(movie.id, token)
    removeMovieFromCache(movie.id)
    navigate('/')
  }

  function startEdit() {
    if (!movie) return
    setEditError(null)
    setEditTitle(movie.title)
    setEditRating(movie.my_rating?.toString() ?? '')
    setEditLocationId(movie.location_id ?? '')
    setEditYear(movie.year?.toString() ?? '')
    setEditRuntime(movie.runtime_minutes?.toString() ?? '')
    setEditImdbRating(movie.imdb_rating?.toString().replace('.', ',') ?? '')
    setEditDirector(movie.director ?? '')
    setEditGenre(movie.genre ?? '')
    setEditPosterUrl(movie.poster_url ?? '')
    setEditOverview(movie.overview ?? '')
    setEditing(true)
  }

  async function handleSaveEdit() {
    if (!movie) return
    const trimmedTitle = editTitle.trim()
    if (!trimmedTitle) {
      setEditError('Titel kan inte vara tom.')
      return
    }
    setSaving(true)
    setEditError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Du måste vara inloggad för att redigera filmer.')
      const updated = await updateMovie(
        movie.id,
        {
          title: trimmedTitle,
          my_rating: editRating ? parseInt(editRating, 10) : null,
          location_id: editLocationId || null,
          ...(movie.is_manual && {
            year: toIntOrNull(editYear),
            runtime_minutes: toIntOrNull(editRuntime),
            imdb_rating: parseImdbRating(editImdbRating),
            director: editDirector.trim() || null,
            genre: editGenre.trim() || null,
            poster_url: editPosterUrl.trim() || null,
            overview: editOverview.trim() || null,
          }),
        },
        token,
      )
      setMovie(updated)
      updateMovieInCache(updated)
      setEditing(false)
    } catch (e) {
      setEditError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  if (loading)
    return (
      <div role="status" className="text-text-muted text-sm">
        Laddar...
      </div>
    )
  if (error)
    return (
      <div role="alert" className="text-danger text-sm">
        {error}
      </div>
    )
  if (!movie) return null

  // Manuella filmer har egna fält; övriga hämtar dem live från TMDB.
  const directorName = movie.is_manual
    ? movie.director
    : tmdb?.credits.crew.find((c) => c.job === 'Director')?.name
  const cast = movie.is_manual ? [] : (tmdb?.credits.cast.slice(0, 6) ?? [])
  const poster = movie.is_manual ? movie.poster_url : tmdb ? posterUrl(tmdb.poster_path) : null
  const genreText = movie.is_manual
    ? movie.genre
    : tmdb && tmdb.genres.length > 0
      ? tmdb.genres.map((g) => g.name).join(', ')
      : null
  const overview = movie.is_manual ? movie.overview : tmdb?.overview

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-4 sm:gap-6">
        <div className="w-36 h-52 mx-auto sm:mx-0 shrink-0 bg-surface-2 rounded-lg border border-border overflow-hidden flex items-center justify-center">
          {poster ? (
            <img
              src={poster}
              alt={movie.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-xs text-text-muted text-center px-2">Ingen poster</span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-medium">{movie.title}</h1>
          <div className="text-sm text-text-muted mt-1 mb-3">
            {movie.year ?? '–'} · {formatRuntime(movie.runtime_minutes)}
            {genreText && ' · ' + genreText}
          </div>
          {movie.tmdb_id == null && (
            <div className="flex items-center gap-2 flex-wrap text-xs text-text-muted bg-surface-2 border border-border rounded-md px-2 py-1.5 mb-3">
              <span>
                {movie.is_manual
                  ? 'Manuellt tillagd film – informationen är ifylld för hand.'
                  : 'Inte matchad mot TMDB ännu – handling, skådespelare och genre saknas.'}
              </span>
              <SignedIn>
                <button
                  onClick={() => setShowMatchModal(true)}
                  className="rounded-md border border-border px-2 py-1.5 min-h-8 text-xs text-text hover:bg-surface"
                >
                  Matcha mot TMDB
                </button>
              </SignedIn>
            </div>
          )}

          {editing ? (
            <div className="mb-3">
              {editError && (
                <div role="alert" className="text-xs text-danger mb-2">
                  {editError}
                </div>
              )}
              <div className="mb-3">
                <label htmlFor="edit-title" className="block text-xs text-text-muted mb-1">
                  Titel
                </label>
                <input
                  id="edit-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full max-w-sm rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                />
              </div>
              {movie.is_manual && (
                <div className="grid grid-cols-2 gap-3 max-w-lg mb-3">
                  <div>
                    <label htmlFor="edit-year" className="block text-xs text-text-muted mb-1">
                      År
                    </label>
                    <input
                      id="edit-year"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={editYear}
                      onChange={(e) => setEditYear(e.target.value.replace(/\D/g, ''))}
                      className="w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-runtime" className="block text-xs text-text-muted mb-1">
                      Speltid (min)
                    </label>
                    <input
                      id="edit-runtime"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={editRuntime}
                      onChange={(e) => setEditRuntime(e.target.value.replace(/\D/g, ''))}
                      className="w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-director" className="block text-xs text-text-muted mb-1">
                      Regissör
                    </label>
                    <input
                      id="edit-director"
                      type="text"
                      value={editDirector}
                      onChange={(e) => setEditDirector(e.target.value)}
                      className="w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-genre" className="block text-xs text-text-muted mb-1">
                      Genre
                    </label>
                    <input
                      id="edit-genre"
                      type="text"
                      value={editGenre}
                      onChange={(e) => setEditGenre(e.target.value)}
                      className="w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="edit-poster" className="block text-xs text-text-muted mb-1">
                      Poster-URL
                    </label>
                    <input
                      id="edit-poster"
                      type="url"
                      inputMode="url"
                      placeholder="https://..."
                      value={editPosterUrl}
                      onChange={(e) => setEditPosterUrl(e.target.value)}
                      className="w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="edit-overview" className="block text-xs text-text-muted mb-1">
                      Handling
                    </label>
                    <textarea
                      id="edit-overview"
                      rows={4}
                      value={editOverview}
                      onChange={(e) => setEditOverview(e.target.value)}
                      className="w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-3 items-end">
                <div>
                  <label htmlFor="edit-rating" className="block text-xs text-text-muted mb-1">
                    Min rating
                  </label>
                  <input
                    id="edit-rating"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={10}
                    value={editRating}
                    onChange={(e) => setEditRating(e.target.value)}
                    className="w-20 rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                  />
                </div>
                {movie.is_manual && (
                  <div>
                    <label htmlFor="edit-imdb-rating" className="block text-xs text-text-muted mb-1">
                      IMDb-rating
                    </label>
                    <input
                      id="edit-imdb-rating"
                      type="text"
                      inputMode="decimal"
                      maxLength={4}
                      placeholder="t.ex. 7,4"
                      value={editImdbRating}
                      onChange={(e) => setEditImdbRating(e.target.value)}
                      className="w-24 rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="edit-location" className="block text-xs text-text-muted mb-1">
                    Placering
                  </label>
                  <select
                    id="edit-location"
                    value={editLocationId}
                    onChange={(e) => setEditLocationId(e.target.value)}
                    className="w-36 rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent"
                  >
                    <option value="">Ingen</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={handleSaveEdit}
                  disabled={saving}
                  className="rounded-md bg-accent text-black px-3 py-2 min-h-11 text-sm font-medium disabled:opacity-50"
                >
                  {saving ? 'Sparar...' : 'Spara'}
                </button>
                <button
                  onClick={() => setEditing(false)}
                  className="rounded-md border border-border px-3 py-2 min-h-11 text-sm"
                >
                  Avbryt
                </button>
              </div>
            </div>
          ) : (
            <div className="flex gap-6 mb-3">
              <div>
                <div className="text-xs text-text-muted">Min rating</div>
                <div className="text-lg font-medium">{movie.my_rating ?? '–'}</div>
              </div>
              <div>
                <div className="text-xs text-text-muted">IMDb</div>
                <div className="text-lg font-medium">{movie.imdb_rating ?? '–'}</div>
              </div>
              <div>
                <div className="text-xs text-text-muted">Placering</div>
                <div className="text-lg font-medium">{movie.location?.name ?? '–'}</div>
              </div>
            </div>
          )}

          {!(editing && movie.is_manual) && overview && (
            <p className="text-sm text-text-muted max-w-lg leading-relaxed whitespace-pre-line">{overview}</p>
          )}
        </div>
      </div>

      {(directorName || cast.length > 0) && (
        <div className="mt-5 pt-4 border-t border-border">
          <div className="text-xs text-text-muted mb-2">
            {cast.length > 0 ? 'Skådespelare & regissör' : 'Regissör'}
          </div>
          <div className="flex flex-wrap gap-2">
            {directorName && (
              <span className="rounded-full border border-border px-3 py-1 text-xs">
                Regissör: {directorName}
              </span>
            )}
            {cast.map((c) => (
              <span key={c.name} className="rounded-full border border-border px-3 py-1 text-xs">
                {c.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {!editing && (
        <SignedIn>
          <div className="mt-5 flex gap-2">
            <button
              onClick={startEdit}
              className="rounded-md border border-border px-3 py-2 min-h-11 text-sm hover:bg-surface-2"
            >
              Redigera
            </button>
            <button
              onClick={handleDelete}
              className="rounded-md border border-border px-3 py-2 min-h-11 text-sm text-danger hover:bg-surface-2"
            >
              Ta bort
            </button>
          </div>
        </SignedIn>
      )}

      {showMatchModal && (
        <MatchMovieModal
          movie={movie}
          onClose={() => setShowMatchModal(false)}
          onMatched={(updated) => {
            setMovie(updated)
            updateMovieInCache(updated)
          }}
        />
      )}
    </div>
  )
}
