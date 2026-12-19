export interface Movie {
  id: string
  user_id: string
  tmdb_id: number | null
  imdb_id: string | null
  title: string
  year: number | null
  runtime_minutes: number | null
  my_rating: number | null // 1-10, null = unseen
  imdb_rating: number | null
  location_id: string | null
  // Manuellt tillagd film (finns inte på TMDB) – fälten nedan används då
  // istället för TMDB-data. Se migration 0004_manual_movies.sql.
  is_manual: boolean
  overview: string | null
  poster_url: string | null
  director: string | null
  genre: string | null
  created_at: string
  location?: { name: string } | null // hämtas via join mot locations
}

type ManualFields = 'is_manual' | 'overview' | 'poster_url' | 'director' | 'genre'

export type MovieInsert = Omit<Movie, 'id' | 'user_id' | 'created_at' | 'location' | ManualFields> &
  Partial<Pick<Movie, ManualFields>>

export type SortColumn =
  | 'title'
  | 'year'
  | 'my_rating'
  | 'imdb_rating'
  | 'runtime_minutes'
  | 'location'
  | 'created_at'
export type SortDirection = 'asc' | 'desc'
