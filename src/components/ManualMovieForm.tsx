import { useState } from 'react'
import { useAuth } from '@clerk/clerk-react'
import { addMovie, parseImdbRating } from '../lib/movies'
import type { Movie } from '../types/movie'
import type { Location } from '../types/location'

interface Props {
  initialTitle: string
  initialYear: string
  locations: Location[]
  onCancel: () => void
  onSaved: (movie: Movie) => void
}

const inputClass =
  'w-full rounded-md bg-surface-2 border border-border px-2 py-1.5 text-base focus:border-accent'

function toIntOrNull(value: string): number | null {
  const n = parseInt(value, 10)
  return Number.isFinite(n) ? n : null
}

// Formulär för filmer som inte finns på TMDB – allt fylls i för hand.
// Sparas med is_manual = true så detaljsidan använder de egna fälten istället
// för att hämta (och be om matchning mot) TMDB.
export default function ManualMovieForm({ initialTitle, initialYear, locations, onCancel, onSaved }: Props) {
  const { getToken } = useAuth()
  const [title, setTitle] = useState(initialTitle)
  const [year, setYear] = useState(initialYear)
  const [runtime, setRuntime] = useState('')
  const [director, setDirector] = useState('')
  const [genre, setGenre] = useState('')
  const [posterUrl, setPosterUrl] = useState('')
  const [overview, setOverview] = useState('')
  const [locationId, setLocationId] = useState('')
  const [myRating, setMyRating] = useState('')
  const [imdbRating, setImdbRating] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Titel måste fyllas i.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Du måste vara inloggad för att lägga till filmer.')
      const movie = await addMovie(
        {
          tmdb_id: null,
          imdb_id: null,
          title: trimmedTitle,
          year: toIntOrNull(year),
          runtime_minutes: toIntOrNull(runtime),
          imdb_rating: parseImdbRating(imdbRating),
          my_rating: toIntOrNull(myRating),
          location_id: locationId || null,
          is_manual: true,
          overview: overview.trim() || null,
          poster_url: posterUrl.trim() || null,
          director: director.trim() || null,
          genre: genre.trim() || null,
        },
        token,
      )
      onSaved(movie)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        handleSave()
      }}
      className="space-y-2"
    >
      <div className="text-xs text-text-muted">Lägg till manuellt – för filmer som saknas på TMDB</div>

      <div>
        <label htmlFor="manual-title" className="block text-xs text-text-muted mb-1">
          Titel *
        </label>
        <input
          id="manual-title"
          type="text"
          required
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="manual-year" className="block text-xs text-text-muted mb-1">
            År
          </label>
          <input
            id="manual-year"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="manual-runtime" className="block text-xs text-text-muted mb-1">
            Speltid (min)
          </label>
          <input
            id="manual-runtime"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={runtime}
            onChange={(e) => setRuntime(e.target.value.replace(/\D/g, ''))}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="manual-director" className="block text-xs text-text-muted mb-1">
            Regissör
          </label>
          <input
            id="manual-director"
            type="text"
            value={director}
            onChange={(e) => setDirector(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="manual-genre" className="block text-xs text-text-muted mb-1">
            Genre
          </label>
          <input
            id="manual-genre"
            type="text"
            placeholder="t.ex. Drama, Komedi"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label htmlFor="manual-poster" className="block text-xs text-text-muted mb-1">
          Poster-URL
        </label>
        <input
          id="manual-poster"
          type="url"
          inputMode="url"
          placeholder="https://..."
          value={posterUrl}
          onChange={(e) => setPosterUrl(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="manual-overview" className="block text-xs text-text-muted mb-1">
          Handling
        </label>
        <textarea
          id="manual-overview"
          rows={3}
          value={overview}
          onChange={(e) => setOverview(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label htmlFor="manual-location" className="block text-xs text-text-muted mb-1">
            Plats
          </label>
          <select
            id="manual-location"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className={inputClass}
          >
            <option value="">Välj plats...</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="manual-rating" className="block text-xs text-text-muted mb-1">
            Din rating (1-10)
          </label>
          <input
            id="manual-rating"
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={myRating}
            onChange={(e) => setMyRating(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="manual-imdb-rating" className="block text-xs text-text-muted mb-1">
            IMDb-rating
          </label>
          <input
            id="manual-imdb-rating"
            type="text"
            inputMode="decimal"
            maxLength={4}
            placeholder="t.ex. 7,4"
            value={imdbRating}
            onChange={(e) => setImdbRating(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="text-xs text-danger">
          {error}
        </div>
      )}

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-md border border-border py-2 min-h-11 text-sm hover:bg-surface-2"
        >
          Tillbaka till sök
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 rounded-md bg-accent text-black py-2 min-h-11 text-sm font-medium disabled:opacity-50"
        >
          {saving ? 'Sparar...' : 'Spara film'}
        </button>
      </div>
    </form>
  )
}
