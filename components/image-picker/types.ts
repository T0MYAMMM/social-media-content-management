/** image-picker — generic image / wallpaper chooser types. The headline API is
 *  ONE button that opens a dialog (Gallery · Upload · Link · Unsplash). Values
 *  carry an optional vertical focal point so the same value can also drive a
 *  reposition-able banner. Portable: the upload backend + Unsplash search are
 *  INJECTED as props (the slice imports no other slice + no backend), so it
 *  drops into any app — page cover, profile header, card hero, wallpaper, … */

export type ImageSource =
  | "color"
  | "gradient"
  | "texture"
  | "upload"
  | "link"
  | "unsplash"
  | "google-photos"
  | "gdrive";

export interface ImageValue {
  type: ImageSource;
  /** color/gradient → CSS value; texture/upload/link/unsplash → URL or FileRef. */
  value: string;
  /** Vertical focal point 0–100 (default 50) — used when rendered as a banner. */
  positionY?: number;
  /** Per-type metadata. unsplash: { photographer, source, thumb, … }. */
  metadata?: Record<string, unknown>;
}

/** A stored image field — legacy raw string, an ImageValue object, or empty. */
export type ImageField = string | ImageValue | null | undefined;

export interface UnsplashPhoto {
  id: string;
  regular: string;
  thumb: string;
  full: string;
  width: number;
  height: number;
  alt: string;
  photographer: string;
  photographerUrl: string;
  /** Click-through page (required by the Unsplash License). */
  source: string;
}

export interface UnsplashSearchResult {
  photos: UnsplashPhoto[];
  total?: number;
  error?: string;
}

/** Inject the upload backend (e.g. wire to the `files` slice). Returns the
 *  stored ref/URL to keep in the image value. */
export type UploadFn = (file: File) => Promise<string>;

/** Inject the Unsplash searcher (e.g. a server route / Convex action). When
 *  omitted, the Unsplash tab browses the bundled curated set only. */
export type UnsplashSearchFn = (query: string, perPage?: number) => Promise<UnsplashSearchResult>;

/** A normalized image returned by Google Drive search. */
export interface GoogleImage {
  id: string;
  thumb: string;
  full: string;
  alt: string;
}

export interface GoogleSearchResult {
  photos: GoogleImage[];
  notice?: string;
}

/** Inject a Google Drive searcher (wired to a Convex action at the app
 *  level). When omitted, the Drive tab shows a "connect" empty state. */
export type GoogleSearchFn = (query: string) => Promise<GoogleSearchResult>;

/** What one Google Photos pick copied into the app's media library. */
export interface GooglePhotosImport {
  imported: number;
  skippedVideos: number;
  /** Already in the library, not an image, or could not be copied. */
  skippedOther: number;
  /** Translated note when the import stopped early but kept what it copied. */
  notice?: string;
}

/** A pick that did not import: a translated message, and whether the fix is to connect again. */
export interface GooglePhotosProblem {
  notice: string;
  reconnect?: boolean;
}

export interface GooglePhotosPickHandlers {
  /** The Picker is ready: send the user to `pickerUri`. */
  onSession: (pickerUri: string) => void;
  /** The user finished picking and the copy has started. */
  onImporting: () => void;
}

/** Inject Google Photos (the Picker API flow) at the app level. The tab only
 *  drives the UI; connecting, polling and importing live behind this. */
export interface GooglePhotosSource {
  /** False when the server has no Google app set up; undefined when unknown. */
  available?: boolean;
  /** Whether the signed-in user has connected Google Photos; undefined while loading. */
  connected: boolean | undefined;
  /** Most photos one pick may import. */
  maxItems: number;
  /** Starts OAuth; the browser leaves for Google and comes back to this page. */
  connect: () => Promise<void>;
  /** Runs one pick. Resolves null when cancelled. */
  pick: (handlers: GooglePhotosPickHandlers) => Promise<GooglePhotosImport | GooglePhotosProblem | null>;
  /** Stops a pick that is waiting for the user. */
  cancel: () => void;
}

/** Shared props threaded from the picker down to the tabs. */
export interface ImageSourceProps {
  onUpload?: UploadFn;
  searchUnsplash?: UnsplashSearchFn;
  googlePhotos?: GooglePhotosSource;
  searchGoogleDrive?: GoogleSearchFn;
  /** Called after Google Photos copied photos into the library (they are not "selected"). */
  onImported?: (result: GooglePhotosImport) => void;
}
