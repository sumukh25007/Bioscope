'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';

import Map, {
  Marker,
  NavigationControl,
  Popup,
  type MapRef,
} from 'react-map-gl/maplibre';

import type { StyleSpecification } from 'maplibre-gl';

import 'maplibre-gl/dist/maplibre-gl.css';

import {
  STATUS_META,
  THREAT_SCALE,
  type Kind,
  type Species,
} from '@/lib/ecosystem';

import KindToggle from './KindToggle';

// Satellite imagery + geographical labels.
const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  name: 'Keystone Satellite Globe',

  projection: {
    type: 'globe',
  },

  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution:
        'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
      maxzoom: 19,
    },

    'esri-labels': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: 'Geographical labels and boundaries © Esri',
      maxzoom: 19,
    },
  },

  layers: [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#07111f',
      },
    },

    {
      id: 'satellite-imagery',
      type: 'raster',
      source: 'esri-satellite',
      paint: {
        'raster-opacity': 1,
        'raster-brightness-min': 0.05,
        'raster-brightness-max': 1,
        'raster-contrast': 0.12,
        'raster-saturation': 0.08,
        'raster-fade-duration': 1,
      },
    },

    {
      id: 'geographical-labels',
      type: 'raster',
      source: 'esri-labels',
      paint: {
        'raster-opacity': 1,
        'raster-fade-duration': 1,
      },
    },
  ],
};

interface GlobeViewProps {
  speciesList: Species[];
  kind: Kind | '';
  onKindChange: (kind: Kind | '') => void;
  kindCounts: {
    flora: number;
    fauna: number;
  };
}

// Calculate the average position of the species.
function centroid(list: Species[]) {
  if (list.length === 0) {
    return {
      latitude: 20,
      longitude: 78,
    };
  }

  const sum = list.reduce(
    (acc, s) => ({
      lat: acc.lat + s.latitude,
      lng: acc.lng + s.longitude,
    }),
    {
      lat: 0,
      lng: 0,
    }
  );

  return {
    latitude: sum.lat / list.length,
    longitude: sum.lng / list.length,
  };
}

export default function GlobeView({
  speciesList,
  kind,
  onKindChange,
  kindCounts,
}: GlobeViewProps) {
  const mapRef = useRef<MapRef>(null);

  const [selected, setSelected] = useState<Species | null>(null);
  const [hovered, setHovered] = useState<Species | null>(null);

  const center = useMemo(
    () => centroid(speciesList),
    [speciesList]
  );

  // Move the globe when the species filter changes.
  useEffect(() => {
    mapRef.current?.flyTo({
      center: [center.longitude, center.latitude],
      duration: 1400,
      essential: true,
    });
  }, [center.latitude, center.longitude]);

  // Navigate to a particular species.
  const focusSpecies = (species: Species) => {
    setSelected(species);
    setHovered(null);

    mapRef.current?.flyTo({
      center: [species.longitude, species.latitude],
      zoom: 5,
      speed: 0.8,
      curve: 1.5,
      essential: true,
    });
  };

  return (
    <div className="relative h-[min(75vh,680px)] min-h-[460px] overflow-hidden rounded-2xl border border-ink-600/70">

      <Map
        ref={mapRef}
        mapStyle={SATELLITE_STYLE}

        initialViewState={{
          ...center,
          zoom: 2.4,
        }}

        minZoom={1.2}
        maxZoom={17}

        // Retain more previously loaded tiles.
        maxTileCacheZoomLevels={8}
        maxTileCacheSize={128}

        // Avoid cancelling tile requests during zooming.
        cancelPendingTileRequestsWhileZooming={false}

        style={{
          width: '100%',
          height: '100%',
        }}

        onClick={() => {
          setSelected(null);
          setHovered(null);
        }}
      >

        {/* Navigation controls */}
        <NavigationControl
          position="top-right"
          showCompass={false}
        />

        {/* Species markers */}
        {speciesList.map((s) => {
          const color = STATUS_META[s.status].color;
          const isFlora = s.kind === 'flora';
          const isHovered = hovered?.id === s.id;

          return (
            <Marker
              key={s.id}
              latitude={s.latitude}
              longitude={s.longitude}
              anchor="center"

              onClick={(e) => {
                e.originalEvent.stopPropagation();
                focusSpecies(s);
              }}
            >

              <div
                className="group relative flex h-8 w-8 items-center justify-center"
                onMouseEnter={() => setHovered(s)}
                onMouseLeave={() => setHovered(null)}
              >

                {/* Species hover card */}
                {isHovered && !selected && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-3 w-56 -translate-x-1/2 overflow-hidden rounded-xl border border-white/20 bg-[#0b1d2b] text-white shadow-2xl">

                    <img
                      src={s.image_url}
                      alt={s.common_name}
                      className="h-24 w-full object-cover"
                    />

                    <div className="p-3">

                      <h4 className="font-display text-sm font-bold">
                        {s.common_name}
                      </h4>

                      <p className="mt-1 text-xs italic text-slate-300">
                        {s.scientific_name}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2">

                        <span className="text-xs text-slate-300">
                          {isFlora ? '🌿 Flora' : '🐾 Fauna'}
                        </span>

                        <span className="flex items-center gap-1 text-xs font-semibold">

                          <span
                            className="h-2 w-2 rounded-full"
                            style={{
                              backgroundColor: color,
                            }}
                          />

                          {STATUS_META[s.status].label}

                        </span>

                      </div>

                      <p className="mt-2 text-[10px] text-slate-400">
                        Click marker for full details
                      </p>

                    </div>

                  </div>
                )}

                {/* Marker design */}
                <button
                  type="button"
                  aria-label={`View ${s.common_name}`}
                  className="relative flex h-8 w-8 items-center justify-center"
                >

                  <span
                    className={`absolute inset-0 rounded-full transition-all ${
                      isHovered
                        ? 'scale-150 opacity-60'
                        : 'opacity-25'
                    }`}
                    style={{
                      backgroundColor: color,
                    }}
                  />

                  <span
                    className={`relative h-3.5 w-3.5 border-2 ${
                      isFlora
                        ? 'rotate-45 rounded-[2px]'
                        : 'rounded-full'
                    } ${
                      s.source === 'scan'
                        ? 'border-tag'
                        : 'border-ink-900'
                    }`}
                    style={{
                      backgroundColor: color,
                    }}
                  />

                </button>

              </div>

            </Marker>
          );
        })}

        {/* Selected species popup */}
        {selected && (
          <Popup
            latitude={selected.latitude}
            longitude={selected.longitude}
            anchor="bottom"
            offset={20}
            closeButton={true}
            maxWidth="260px"
            onClose={() => setSelected(null)}
          >

            <div className="w-60 overflow-hidden rounded-xl bg-paper text-ink-900 shadow-2xl">

              <img
                src={selected.image_url}
                alt={selected.common_name}
                className="h-32 w-full object-cover"
              />

              <div className="p-3">

                <div className="flex items-start justify-between gap-2">

                  <h4 className="font-display text-lg leading-tight">
                    {selected.common_name}
                  </h4>

                  <span className="mt-1 flex items-center gap-1 font-mono text-[11px] font-bold">

                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          STATUS_META[selected.status].color,
                      }}
                    />

                    {selected.status}

                  </span>

                </div>

                <p className="font-display text-sm italic text-ink-600">
                  {selected.scientific_name}
                </p>

                <Link
                  href={`/species/${selected.id}`}
                  className="mt-2 inline-block font-mono text-[11px] uppercase tracking-wider underline underline-offset-2"
                >
                  Open field guide page →
                </Link>

              </div>

            </div>

          </Popup>
        )}

      </Map>

      {/* Flora and fauna filters */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">

        <div className="pointer-events-auto">

          <KindToggle
            value={kind}
            onChange={onKindChange}
            counts={kindCounts}
            compact
          />

        </div>

      </div>

      {/* Threat-level legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg bg-ink-900/85 px-3 py-2 font-mono text-[11px] text-mist backdrop-blur">

        {THREAT_SCALE.map((code) => (

          <span
            key={code}
            className="flex items-center gap-1.5"
          >

            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: STATUS_META[code].color,
              }}
            />

            {code}

          </span>

        ))}

        <span className="flex items-center gap-1.5 border-l border-ink-600 pl-3">

          <span className="h-2.5 w-2.5 rotate-45 rounded-[1px] bg-mist" />

          flora

          <span className="ml-2 h-2.5 w-2.5 rounded-full bg-mist" />

          fauna

        </span>

      </div>

    </div>
  );
}