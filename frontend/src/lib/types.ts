export type CaptionSource = "description" | "firstComment" | "descriptionOrFirstComment" | "none";

export interface TimelineComment {
  author: string;
  text: string;
  createdAt: string;
}

export interface TimelineAsset {
  id: string;
  type: "image" | "video";
  takenAt: string;
  localDateTime: string;
  caption: string | null;
  comments: TimelineComment[];
  lat: number | null;
  lng: number | null;
  width: number | null;
  height: number | null;
  city: string | null;
  country: string | null;
  /** Liked in Immich or a favorite of the owner; missing from older servers. */
  liked?: boolean;
}

/** A place picked in the admin, e.g. the start of a trip. */
export interface Place {
  name: string;
  lat: number;
  lng: number;
}

/** Where a trip starts and ends; shown on the map and in the tour without photos. */
export interface Trip {
  start: Place | null;
  end: Place | null;
}

export interface Timeline {
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  captionSource: CaptionSource;
  albumComments: TimelineComment[];
  tour: TourSettings;
  /** Missing in timelines from older servers (and the demo before it had one). */
  trip?: Trip;
  /** Accent colour id (lib/accents.ts); missing from older servers. */
  accent?: string;
  /** The real route from GeoPulse, when switched on for the link. */
  route?: RouteLeg[] | null;
  assets: TimelineAsset[];
}

/** Part of the recorded route with one means of transport (GeoPulse movement type). */
export interface RouteLeg {
  mode: string;
  /** Latitude, longitude, Unix time in seconds. */
  points: [number, number, number][];
}

export interface TourSettings {
  intervalSeconds: number;
  radiusMeters: number;
  /** 0 = play videos to the end. */
  videoMaxSeconds: number;
  /** A click on a photo starts the tour there instead of the gallery; missing from older servers. */
  fromPhoto?: boolean;
  /** Liked photos needed for the highlights tour, 0 = off; missing from older servers. */
  highlightMin?: number;
  /** Place card with a map pause when the place changes; missing from older servers = on. */
  placeCards?: boolean;
}

export interface ShareDto {
  id: number;
  albumId: string;
  url: string;
  titleOverride: string | null;
  enabled: boolean;
  expiresAt: string | null;
  expired: boolean;
  hasPassword: boolean;
  captionSource: CaptionSource;
  showComments: boolean;
  tourIntervalSeconds: number;
  tourRadiusMeters: number;
  tourVideoMaxSeconds: number;
  tripStart: Place | null;
  tripEnd: Place | null;
  tripEndSameAsStart: boolean;
  showRoute: boolean;
  /** Whether GeoPulse may be used for this link (by this user, created by an allowed user). */
  geopulseAllowed?: boolean;
  accent: string;
  photoClickTour: boolean;
  highlightMinLikes: number;
  tourPlaceCards: boolean;
  /** GeoPulse route range beyond the photos (ISO), null = first / last photo. */
  routeFrom: string | null;
  routeTo: string | null;
  createdAt: string;
  createdBy: string | null;
}

export interface AdminAlbum {
  id: string;
  albumName: string;
  description: string | null;
  assetCount: number;
  thumbnailAssetId: string | null;
  startDate: string | null;
  endDate: string | null;
  shares: ShareDto[];
}
