'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';

export type LocationValue = {
  lat: number;
  lng: number;
  address: string;
  isInTashkent: boolean;
  isInUzbekistan: boolean;
};

type RouteInfo = {
  showroomName: string;
  distanceKm: number;
  durationMin: number;
  coordinates: Array<[number, number]>;
  isFallback: boolean;
};

const TASHKENT_CENTER = { lat: 41.311081, lng: 69.279723 };

// Expanded bounds for Tashkent
const isInBounds = (lat: number, lng: number) =>
  lat >= 41.1 && lat <= 41.45 && lng >= 69.1 && lng <= 69.45;

const isInUzbekistanBounds = (lat: number, lng: number) =>
  lat >= 37.17 && lat <= 45.59 && lng >= 55.99 && lng <= 73.15;

const SHOWROOMS = [
  {
    id: 'olim-polvon',
    name: 'Olim Polvon filiali',
    lat: 41.2294433,
    lng: 69.1730268,
    address: 'YEC, Tashkent Ring Automobile Road',
  },
  {
    id: 'algoritim',
    name: 'Algoritim filiali',
    lat: 41.2621776,
    lng: 69.147668,
    address: 'Samarqand Yec Gilamlari',
  },
];

const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const findNearestShowroom = (lat: number, lng: number) => {
  let nearest = SHOWROOMS[0];
  let bestDist = haversineKm(lat, lng, nearest.lat, nearest.lng);
  for (let i = 1; i < SHOWROOMS.length; i++) {
    const d = haversineKm(lat, lng, SHOWROOMS[i].lat, SHOWROOMS[i].lng);
    if (d < bestDist) {
      bestDist = d;
      nearest = SHOWROOMS[i];
    }
  }
  return { showroom: nearest, straightKm: bestDist };
};

const isAddressTashkent = (address: Record<string, unknown>) => {
  const pick = (key: string) => {
    const value = address[key];
    return typeof value === 'string' ? value.toLowerCase() : '';
  };

  const fields = [
    pick('city'),
    pick('town'),
    pick('municipality'),
    pick('city_district'),
    pick('county'),
    pick('state'),
    pick('state_district'),
  ]
    .filter(Boolean)
    .join(' ');

  return fields.includes('tashkent') || fields.includes('toshkent');
};

const isAddressUzbekistan = (address: Record<string, unknown>) => {
  const pick = (key: string) => {
    const value = address[key];
    return typeof value === 'string' ? value.toLowerCase() : '';
  };

  const countryCode = pick('country_code');
  const country = pick('country');
  const state = pick('state');

  if (countryCode) return countryCode === 'uz';

  const joined = [country, state].filter(Boolean).join(' ');
  return joined.includes('uzbekistan') || joined.includes("o'zbekiston");
};

function createResilientOsmLayer(L: any) {
  let errorCount = 0;
  let switched = false;
  const primary = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    errorTileUrl: '',
  });

  primary.on('tileerror', () => {
    errorCount += 1;
    if (!switched && errorCount >= 6 && primary._map) {
      switched = true;
      const map = primary._map;
      map.removeLayer(primary);
      const fallback = L.tileLayer('https://{s}.tile.openstreetmap.de/{z}/{x}/{y}.png', {
        maxZoom: 19,
        errorTileUrl: '',
      });
      fallback.addTo(map);
      setTimeout(() => map.invalidateSize(), 100);
    }
  });

  return primary;
}

type Props = {
  value: LocationValue | null;
  onChange: (value: LocationValue | null) => void;
  showWarning?: boolean;
  showActionButton?: boolean;
};

export default function LocationPicker({
  value,
  onChange,
  showWarning = true,
  showActionButton = false,
}: Props) {
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const routeLayerRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const fullScreenMapContainerRef = useRef<HTMLDivElement>(null);
  const viewStateRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null);

  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('Manzilni xaritadan tanlang.');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isCurrentGps, setIsCurrentGps] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).L) {
      setReady(true);
    }
  }, []);

  // Stability Refs to avoid stale closures in Leaflet events
  const onChangeRef = useRef(onChange);
  const loadingRef = useRef(loading);
  const readyRef = useRef(ready);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { loadingRef.current = loading; }, [loading]);
  useEffect(() => { readyRef.current = ready; }, [ready]);

  // Lock body scroll when fullscreen map is open
  useEffect(() => {
    if (!isFullScreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullScreen]);

  const applyMarker = (lat: number, lng: number, map: any, gpsMode = isCurrentGps) => {
    const L = (window as any).L;
    if (!L || !map) return null;

    const customIcon = L.divIcon({
      className: 'custom-yandex-marker',
      html: gpsMode
        ? `
          <div class="relative flex items-center justify-center">
            <span class="absolute h-10 w-10 rounded-full bg-emerald-400/35 animate-ping"></span>
            <div class="relative w-9 h-9 bg-white rounded-full shadow-lg border-2 border-emerald-500 flex items-center justify-center">
              <div class="w-4 h-4 bg-emerald-500 rounded-full"></div>
            </div>
          </div>
        `
        : `
          <div class="relative flex items-center justify-center">
            <div class="absolute w-10 h-10 bg-white rounded-full shadow-lg border border-white/50 flex items-center justify-center">
               <div class="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center text-white">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                    <polyline points="9 22 9 12 15 12 15 22"></polyline>
                  </svg>
               </div>
            </div>
            <div class="absolute -bottom-1 w-2 h-2 bg-red-500 rotate-45 transform"></div>
          </div>
        `,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    if (markerRef.current) {
      if (markerRef.current._map !== map) {
        markerRef.current.remove();
        markerRef.current = L.marker([lat, lng], { icon: customIcon }).addTo(map);
      } else {
        markerRef.current.setIcon(customIcon);
        markerRef.current.setLatLng([lat, lng]);
      }
    } else {
      markerRef.current = L.marker([lat, lng], { icon: customIcon }).addTo(map);
    }

    markerRef.current.unbindTooltip();
    markerRef.current.bindTooltip(
      `
      <div class="flex items-center gap-2 p-1">
        <span class="font-bold text-[11px] whitespace-nowrap">${gpsMode ? 'Joriy joylashuvingiz' : 'Sizning manzilingiz'}</span>
      </div>
    `,
      {
        permanent: true,
        direction: 'right',
        className: 'yandex-label-tooltip',
        offset: [24, 0],
      },
    );

    return markerRef.current;
  };

  const applyShowroomMarkers = (map: any) => {
    const L = (window as any).L;
    if (!L || !map) return;

    SHOWROOMS.forEach((sr) => {
      const showroomIcon = L.divIcon({
        className: 'custom-showroom-marker',
        html: `
          <div class="relative group">
            <div class="flex items-center justify-center w-10 h-10 bg-white rounded-full shadow-lg border-2 border-primary overflow-hidden transition-transform group-hover:scale-110">
              <img src="/logo.png" alt="YEC" class="w-8 h-8 object-contain" />
            </div>
            <div class="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-primary rotate-45 transform"></div>
          </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 40],
      });

      L.marker([sr.lat, sr.lng], { icon: showroomIcon })
        .addTo(map)
        .bindTooltip(
          `
          <div class="p-1">
            <p class="font-bold text-xs text-primary">${sr.name}</p>
            <p class="text-[10px] text-ink/60">${sr.address}</p>
          </div>
        `,
          {
            direction: 'top',
            offset: [0, -40],
            className: 'yandex-label-tooltip',
          },
        );
    });
  };

  const drawRouteOnMap = (map: any, info: RouteInfo | null) => {
    const L = (window as any).L;
    if (!L || !map) return;

    if (routeLayerRef.current) {
      routeLayerRef.current.remove();
      routeLayerRef.current = null;
    }

    if (!info || info.coordinates.length < 2) return;

    routeLayerRef.current = L.polyline(info.coordinates, {
      color: info.isFallback ? '#f59e0b' : '#0284c7',
      weight: 4,
      opacity: 0.85,
      dashArray: info.isFallback ? '8, 8' : undefined,
      lineJoin: 'round',
      lineCap: 'round',
    }).addTo(map);
  };

  const computeAndDrawRoute = async (lat: number, lng: number, map: any) => {
    const { showroom, straightKm } = findNearestShowroom(lat, lng);
    const fallbackRoute: RouteInfo = {
      showroomName: showroom.name,
      distanceKm: straightKm,
      durationMin: Math.max(5, Math.round((straightKm / 30) * 60)),
      coordinates: [
        [showroom.lat, showroom.lng],
        [lat, lng],
      ],
      isFallback: true,
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const url = `https://router.project-osrm.org/route/v1/driving/${showroom.lng},${showroom.lat};${lng},${lat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timeout));
      if (!res.ok) throw new Error('Route unavailable');
      const data = await res.json();
      const route = data?.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const latLngs: Array<[number, number]> = coords.map(([cLng, cLat]: [number, number]) => [cLat, cLng]);
        const info: RouteInfo = {
          showroomName: showroom.name,
          distanceKm: (route.distance || straightKm * 1000) / 1000,
          durationMin: Math.max(3, Math.round((route.duration || 600) / 60)),
          coordinates: latLngs,
          isFallback: false,
        };
        setRouteInfo(info);
        drawRouteOnMap(map, info);
        return;
      }
    } catch {
      // Fall back to direct dashed line when routing service is unreachable
    }

    setRouteInfo(fallbackRoute);
    drawRouteOnMap(map, fallbackRoute);
  };

  const reverseGeocode = async (lat: number, lng: number) => {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'YECMarket/1.0',
      },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));
    if (!response.ok) {
      throw new Error('Geocoding failed');
    }
    return response.json();
  };

  const selectLocation = async (
    lat: number,
    lng: number,
    targetMap: any,
    silent = false,
    gpsMode = false,
  ) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    setGpsError(null);
    setIsCurrentGps(gpsMode);

    if (!silent) {
      setLoading(true);
      setMessage('Manzil tekshirilmoqda...');
    }

    try {
      if (targetMap) {
        applyMarker(lat, lng, targetMap, gpsMode);
        targetMap.setView([lat, lng], 16);
      }

      void computeAndDrawRoute(lat, lng, targetMap);

      let addressText = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      let inUzbekistan = isInUzbekistanBounds(lat, lng);
      let inTashkent = isInBounds(lat, lng);

      try {
        const data = await reverseGeocode(lat, lng);
        if (data?.display_name) addressText = data.display_name;
        if (data?.address) {
          inUzbekistan = isAddressUzbekistan(data.address);
          inTashkent = inUzbekistan && inTashkent && isAddressTashkent(data.address);
        } else {
          inTashkent = inUzbekistan && inTashkent;
        }
      } catch {
        inTashkent = inUzbekistan && inTashkent;
      }

      if (onChangeRef.current) {
        onChangeRef.current({
          lat,
          lng,
          address: addressText,
          isInTashkent: inTashkent,
          isInUzbekistan: inUzbekistan,
        });
      }

      if (!silent) {
        setMessage(
          !inUzbekistan
            ? "Tanlangan manzil O'zbekiston hududidan tashqarida."
            : inTashkent
              ? 'Toshkent shahri ichida. Manzil qabul qilindi.'
              : 'Toshkent shahri tashqarisida. Yuk tashish kelishiladi.',
        );
      }
    } catch {
      if (!silent) setMessage("Manzilni aniqlab bo'lmadi. Qayta urinib ko'ring.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleUseMyLocation = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      const msg = "Brauzeringiz joriy lokatsiyani aniqlashni qo'llab-quvvatlamaydi.";
      setMessage(msg);
      setGpsError(msg);
      return;
    }
    if (loadingRef.current) return;

    setLoading(true);
    setMessage('Joriy joylashuv aniqlanmoqda...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void selectLocation(pos.coords.latitude, pos.coords.longitude, mapRef.current, false, true);
      },
      (err) => {
        setLoading(false);
        const msg =
          err.code === 1
            ? "Joylashuvga ruxsat berilmadi. Brauzer sozlamalaridan ruxsat bering."
            : err.code === 2
              ? "GPS signali topilmadi. Qurilmangizda lokatsiyani yoqing."
              : "Joylashuvni aniqlash vaqti tugadi. Qayta urinib ko'ring.";
        setMessage(msg);
        setGpsError(msg);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const toggleFullScreen = (next: boolean) => {
    if (mapRef.current) {
      const center = mapRef.current.getCenter();
      viewStateRef.current = {
        lat: center.lat,
        lng: center.lng,
        zoom: mapRef.current.getZoom(),
      };
    }
    setIsFullScreen(next);
  };

  useEffect(() => {
    if (!ready || !mapContainerRef.current) return;

    const L = (window as any).L;
    if (!L) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const targetContainer = isFullScreen ? fullScreenMapContainerRef.current : mapContainerRef.current;
    if (!targetContainer) return;

    const initialCenter: [number, number] = viewStateRef.current
      ? [viewStateRef.current.lat, viewStateRef.current.lng]
      : value
        ? [value.lat, value.lng]
        : [TASHKENT_CENTER.lat, TASHKENT_CENTER.lng];

    const initialZoom = viewStateRef.current?.zoom ?? (value ? 16 : 12);

    const map = L.map(targetContainer, {
      zoomControl: false,
      attributionControl: false,
      tap: false,
      touchZoom: true,
      bounceAtZoomLimits: false,
      zoomAnimation: true,
      markerZoomAnimation: true,
      inertia: true,
      inertiaResistance: 4000,
    }).setView(initialCenter, initialZoom);

    const osmLayer = createResilientOsmLayer(L);
    osmLayer.addTo(map);

    const googleStreets = L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      errorTileUrl: '',
    });

    const googleHybrid = L.tileLayer('https://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      errorTileUrl: '',
    });

    L.control
      .layers(
        {
          'Standart xarita': osmLayer,
          'Google Xarita': googleStreets,
          "Google Yo'ldosh": googleHybrid,
        },
        undefined,
        { position: 'topleft' },
      )
      .addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    map.on('click', (event: any) => {
      const { lat, lng } = event.latlng;
      void selectLocation(lat, lng, map, false, false);
    });

    if (value) {
      applyMarker(value.lat, value.lng, map, isCurrentGps);
      if (routeInfo) {
        drawRouteOnMap(map, routeInfo);
      } else {
        void computeAndDrawRoute(value.lat, value.lng, map);
      }
    }

    applyShowroomMarkers(map);
    mapRef.current = map;

    const handleResize = () => {
      map.invalidateSize({ animate: false });
    };

    const t1 = setTimeout(handleResize, 60);
    const t2 = setTimeout(handleResize, 220);
    const t3 = setTimeout(handleResize, 500);
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      if (mapRef.current === map) {
        map.remove();
        mapRef.current = null;
        markerRef.current = null;
        routeLayerRef.current = null;
      }
    };
  }, [ready, isFullScreen]);

  useEffect(() => {
    if (!ready || !mapRef.current || !value) return;

    applyMarker(value.lat, value.lng, mapRef.current, isCurrentGps);
    mapRef.current.setView([value.lat, value.lng], Math.max(mapRef.current.getZoom() || 16, 15));
    void computeAndDrawRoute(value.lat, value.lng, mapRef.current);
  }, [ready, value?.lat, value?.lng]);

  return (
    <div className="space-y-3">
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <style>{`
        .yandex-label-tooltip {
          background: white !important;
          border: none !important;
          box-shadow: 0 4px 15px rgba(0,0,0,0.15) !important;
          border-radius: 8px !important;
          padding: 4px 8px !important;
          color: #333 !important;
          font-family: inherit !important;
        }
        .yandex-label-tooltip:before {
          border-right-color: white !important;
        }
        .leaflet-tooltip-right:before {
          left: -10px !important;
          border-right-color: white !important;
        }
        .custom-yandex-marker,
        .custom-showroom-marker {
          background: none !important;
          border: none !important;
        }
        .leaflet-container {
          cursor: grab !important;
          touch-action: none !important;
        }
        .leaflet-container:active,
        .leaflet-dragging .leaflet-container {
          cursor: grabbing !important;
        }
        .leaflet-container .leaflet-marker-icon,
        .leaflet-container .leaflet-popup,
        .leaflet-container .leaflet-control {
          cursor: pointer !important;
        }
      `}</style>
      <Script
        src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
        onLoad={() => setReady(true)}
        onReady={() => setReady(true)}
        strategy="afterInteractive"
      />

      <div className="group relative overflow-hidden rounded-2xl md:rounded-3xl border border-black/[0.06] bg-sand/20 shadow-[0_12px_32px_rgba(0,0,0,0.06)]">
        <div ref={mapContainerRef} className="h-60 w-full sm:h-64 md:h-80" />

        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4 pointer-events-none z-[1000]">
          <div className="flex justify-between items-end gap-2.5">
            <div className="max-w-[72%] pointer-events-auto rounded-2xl bg-white/95 p-2.5 sm:p-3 shadow-xl backdrop-blur-md border border-white/40">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink/45">Manzil</p>
                {routeInfo && (
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                    {routeInfo.distanceKm.toFixed(1)} km • ~{routeInfo.durationMin} daq
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-ink line-clamp-2 leading-snug">
                {loading ? 'Aniqlanmoqda...' : value?.address || 'Manzil tanlanmagan'}
              </p>
            </div>

            <div className="flex flex-col gap-2 pointer-events-auto">
              {/* My Location Button */}
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-500 text-white shadow-xl shadow-emerald-500/35 transition hover:bg-emerald-600 active:scale-95"
                title="Mening lokatsiyam"
                aria-label="Mening lokatsiyam"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>

              {/* Maximize Button */}
              <button
                type="button"
                onClick={() => toggleFullScreen(true)}
                className="flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-primary text-white shadow-xl shadow-primary/30 transition hover:bg-primary/90 active:scale-95"
                title="Kattalashtirish"
                aria-label="Xaritani kattalashtirish"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {gpsError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-center justify-between gap-2">
          <span>{gpsError}</span>
          <button
            type="button"
            onClick={() => setGpsError(null)}
            className="shrink-0 text-red-500 hover:text-red-700 font-bold"
            aria-label="Yopish"
          >
            ✕
          </button>
        </div>
      )}

      {showActionButton && (
        <button
          type="button"
          onClick={handleUseMyLocation}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50 py-3.5 text-sm font-bold text-emerald-700 transition-all hover:bg-emerald-100 hover:border-emerald-300 active:scale-95 shadow-sm"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          Mening joriy joylashuvimni aniqlash
        </button>
      )}

      {showWarning && value && value.isInUzbekistan === false && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-300 rounded-2xl bg-red-50 border border-red-200 p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-red-100 rounded-lg text-red-600">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-7.938 4h15.876c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L2.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-bold text-red-900">Xatolik</p>
              <p className="text-xs text-red-800/85 mt-0.5 leading-relaxed">
                Tanlangan manzil O&apos;zbekiston hududidan tashqarida. Buyurtma berish uchun O&apos;zbekiston ichidagi manzilni tanlang.
              </p>
            </div>
          </div>
        </div>
      )}

      {showWarning && value && value.isInUzbekistan !== false && !value.isInTashkent && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-300 rounded-2xl bg-amber-50 border border-amber-200 p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-amber-100 rounded-lg text-amber-600">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-bold text-amber-900">Diqqat!</p>
              <p className="text-xs text-amber-800/80 mt-0.5 leading-relaxed">
                Tanlangan manzil Toshkent shahri tashqarisida. Bu xududga tekin dastavkamiz hozircha yo&apos;q.
                Adminlarimiz siz bilan bog&apos;lanib yetkazib berish narxini kelishishadi.
              </p>
            </div>
          </div>
        </div>
      )}

      {isFullScreen && (
        <div className="fixed inset-0 z-[3000] flex h-[100dvh] w-full flex-col bg-white">
          {/* Top Bar with explicit Orqaga (BACK) button and safe-area padding */}
          <div className="flex items-center justify-between gap-3 border-b bg-white px-3 sm:px-6 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-sm">
            <button
              type="button"
              onClick={() => toggleFullScreen(false)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-ink transition hover:bg-slate-200 active:scale-95"
              aria-label="Orqaga"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              <span>Orqaga</span>
            </button>

            <div className="min-w-0 flex-1 text-center">
              <h3 className="text-sm sm:text-lg font-serif font-bold text-ink truncate">Manzilni tanlang</h3>
              <p className="text-[11px] text-ink/60 truncate">Xarita ustiga bosing</p>
            </div>

            <button
              type="button"
              onClick={() => toggleFullScreen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ink hover:bg-slate-200 transition active:scale-95"
              aria-label="Yopish"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="relative flex-1 min-h-0 bg-sand/10">
            <div ref={fullScreenMapContainerRef} className="absolute inset-0 h-full w-full" />

            {/* Address + Route + Status Floating Card (kept away from top-left layers & top-right zoom) */}
            <div className="pointer-events-none absolute bottom-4 left-3 right-20 md:right-auto md:w-96 z-[1000] space-y-2">
              <div className="pointer-events-auto rounded-2xl bg-white/95 p-3 sm:p-4 shadow-2xl backdrop-blur-md border border-slate-200/80">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-ink/45">Hozirgi manzil</p>
                  {routeInfo && (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                      {routeInfo.showroomName}: {routeInfo.distanceKm.toFixed(1)} km (~{routeInfo.durationMin} daq)
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-semibold text-ink line-clamp-2">
                  {loading ? 'Aniqlanmoqda...' : value?.address || 'Xaritadan manzilni belgilang'}
                </p>
                {gpsError ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-red-600">{gpsError}</p>
                ) : message ? (
                  <p className="mt-1 text-[11px] text-ink/60">{message}</p>
                ) : null}
              </div>

              {value && value.isInUzbekistan === false && (
                <div className="pointer-events-auto rounded-2xl bg-red-500 p-3 shadow-xl text-white text-xs font-semibold">
                  Tanlangan manzil O&apos;zbekiston hududidan tashqarida.
                </div>
              )}

              {value && value.isInUzbekistan !== false && !value.isInTashkent && (
                <div className="pointer-events-auto rounded-2xl bg-amber-500 p-3 shadow-xl text-white text-xs font-semibold">
                  Toshkentdan tashqari hudud: yetkazib berish narxi kelishiladi.
                </div>
              )}
            </div>

            {/* Bottom-Right Action Controls: Current Location + Exit Fullscreen */}
            <div className="absolute bottom-4 right-3 sm:bottom-6 sm:right-6 z-[1000] flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-emerald-500 text-white shadow-2xl shadow-emerald-500/40 transition hover:bg-emerald-600 active:scale-90"
                title="Mening joriy joylashuvim"
                aria-label="Mening joriy joylashuvim"
              >
                <svg className="w-6 h-6 sm:w-7 sm:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => toggleFullScreen(false)}
                className="flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-primary text-white shadow-2xl shadow-primary/40 transition hover:bg-primary/90 active:scale-90"
                title="Kichraytirish"
                aria-label="Kichraytirish"
              >
                <svg className="w-6 h-6 sm:w-7 sm:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3" />
                </svg>
              </button>
            </div>
          </div>

          <div className="border-t bg-white px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => toggleFullScreen(false)}
              className="btn-primary w-full py-3.5 text-sm sm:text-base shadow-xl shadow-primary/20"
            >
              Tanlangan manzilni saqlash
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
