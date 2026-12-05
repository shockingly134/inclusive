"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Compass,
  LocateFixed,
  MapPin,
  Star,
} from "lucide-react";
import type { VerdictCode } from "@/core/types";

export interface SingaporeMapPin {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  photoUrl?: string | null;
  matrixScore: number;
  verdict: VerdictCode;
  verdictLabel: string;
  starRating?: string | null;
  highlight?: string;
  costLabel?: string;
  categoryLabel?: string;
}

export interface SingaporeMapViewProps {
  pins: SingaporeMapPin[];
  selectedPinId?: string | null;
  onSelectPin?: (id: string) => void;
  onVetPlace: (pin: SingaporeMapPin) => void;
  onComparePlace?: (pin: SingaporeMapPin) => void;
}

const FULL_SG_BOUNDS = {
  minLat: 1.248,
  maxLat: 1.435,
  minLng: 103.675,
  maxLng: 104.035,
};

function getVerdictDotClass(verdict: VerdictCode): string {
  switch (verdict) {
    case "evidence_matches":
      return "bg-[var(--iw-ok)]";
    case "workable_with_tweaks":
      return "bg-[var(--iw-warn)]";
    case "evidence_flags_blockers":
      return "bg-[var(--iw-danger)]";
    case "insufficient_evidence":
      return "bg-[var(--iw-unknown)]";
  }
}

function projectToPercent(
  lat: number,
  lng: number,
  bounds: typeof FULL_SG_BOUNDS,
): { xPct: number; yPct: number } {
  const xRaw =
    ((lng - bounds.minLng) / Math.max(0.001, bounds.maxLng - bounds.minLng)) *
    100;
  const yRaw =
    ((bounds.maxLat - lat) / Math.max(0.001, bounds.maxLat - bounds.minLat)) *
    100;
  return {
    xPct: Math.max(8, Math.min(92, xRaw)),
    yPct: Math.max(12, Math.min(72, yRaw)),
  };
}

export function SingaporeMapView({
  pins,
  selectedPinId,
  onSelectPin,
  onVetPlace,
  onComparePlace,
}: SingaporeMapViewProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    pins[0]?.id ?? null,
  );
  const [zoomedToPins, setZoomedToPins] = useState(false);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>(
    {},
  );

  useEffect(() => {
    if (pins.length > 0 && !pins.some((p) => p.id === internalSelectedId)) {
      setInternalSelectedId(pins[0].id);
    }
  }, [pins, internalSelectedId]);

  const activeId = selectedPinId ?? internalSelectedId ?? pins[0]?.id ?? null;
  const activePin = useMemo(
    () => pins.find((p) => p.id === activeId) ?? pins[0] ?? null,
    [pins, activeId],
  );

  const bounds = useMemo(() => {
    if (!zoomedToPins || pins.length === 0) {
      return FULL_SG_BOUNDS;
    }
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const pin of pins) {
      if (pin.lat < minLat) minLat = pin.lat;
      if (pin.lat > maxLat) maxLat = pin.lat;
      if (pin.lng < minLng) minLng = pin.lng;
      if (pin.lng > maxLng) maxLng = pin.lng;
    }
    const latSpan = Math.max(0.035, maxLat - minLat);
    const lngSpan = Math.max(0.055, maxLng - minLng);
    const padLat = latSpan * 0.32;
    const padLng = lngSpan * 0.28;
    return {
      minLat: minLat - padLat,
      maxLat: maxLat + padLat,
      minLng: minLng - padLng,
      maxLng: maxLng + padLng,
    };
  }, [pins, zoomedToPins]);

  // Project pins with gentle radial nudge if two markers sit within 8% of each other
  const projectedPins = useMemo(() => {
    const positioned = pins.map((pin) => {
      const pos = projectToPercent(pin.lat, pin.lng, bounds);
      return { pin, xPct: pos.xPct, yPct: pos.yPct };
    });

    for (let i = 0; i < positioned.length; i += 1) {
      for (let j = i + 1; j < positioned.length; j += 1) {
        const dx = positioned[j].xPct - positioned[i].xPct;
        const dy = positioned[j].yPct - positioned[i].yPct;
        const dist = Math.hypot(dx, dy);
        if (dist < 9) {
          const angle = ((j - i) * 1.15) % (Math.PI * 2);
          positioned[j].xPct = Math.max(
            9,
            Math.min(91, positioned[j].xPct + Math.cos(angle) * 6.5),
          );
          positioned[j].yPct = Math.max(
            12,
            Math.min(70, positioned[j].yPct + Math.sin(angle) * 6.5),
          );
        }
      }
    }
    return positioned;
  }, [pins, bounds]);

  const handleSelect = (id: string) => {
    setInternalSelectedId(id);
    onSelectPin?.(id);
  };

  // Helper to project reference SG landmarks onto the same bounds so coastline & labels match zoomed/full modes
  const sgIslandPath = useMemo(() => {
    const coords: Array<[number, number]> = [
      [1.33, 103.63],
      [1.43, 103.70],
      [1.465, 103.81],
      [1.435, 103.90],
      [1.39, 103.99],
      [1.36, 104.03],
      [1.315, 103.98],
      [1.295, 103.90],
      [1.272, 103.86],
      [1.265, 103.82],
      [1.288, 103.77],
      [1.305, 103.70],
    ];
    return (
      coords
        .map(([lat, lng], idx) => {
          const x =
            ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 1000;
          const y =
            ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * 600;
          return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(" ") + " Z"
    );
  }, [bounds]);

  const sgTransitCorridors = useMemo(() => {
    const lines: Array<Array<[number, number]>> = [
      // East-West corridor (Jurong -> City Hall -> Changi)
      [
        [1.333, 103.742],
        [1.308, 103.790],
        [1.286, 103.833],
        [1.293, 103.852],
        [1.320, 103.913],
        [1.358, 103.989],
      ],
      // North-South / Marina corridor
      [
        [1.429, 103.835],
        [1.350, 103.849],
        [1.304, 103.832],
        [1.282, 103.851],
      ],
      // Circle / Harbourfront corridor
      [
        [1.265, 103.822],
        [1.281, 103.859],
        [1.301, 103.856],
        [1.351, 103.872],
      ],
    ];
    return lines.map((pts) =>
      pts
        .map(([lat, lng], idx) => {
          const x =
            ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 1000;
          const y =
            ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * 600;
          return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(" "),
    );
  }, [bounds]);

  const neighbourhoodLabels = useMemo(() => {
    const spots: Array<{ label: string; lat: number; lng: number }> = [
      { label: "Jurong", lat: 1.335, lng: 103.742 },
      { label: "Orchard", lat: 1.306, lng: 103.832 },
      { label: "Tiong Bahru", lat: 1.284, lng: 103.826 },
      { label: "Marina Bay", lat: 1.281, lng: 103.861 },
      { label: "Bugis", lat: 1.302, lng: 103.858 },
      { label: "Changi", lat: 1.355, lng: 103.988 },
    ];
    return spots.map((s) => ({
      label: s.label,
      x: ((s.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 1000,
      y: ((bounds.maxLat - s.lat) / (bounds.maxLat - bounds.minLat)) * 600,
    }));
  }, [bounds]);

  return (
    <section
      aria-label="Interactive Singapore places map"
      className="relative h-[500px] w-full overflow-hidden rounded-[22px] border-[1.5px] border-[#C9C1B2] bg-[#DCE5DF] shadow-xs sm:h-[540px]"
    >
      {/* Stylized Singapore Geography SVG */}
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <rect width="1000" height="600" fill="#DCE5DF" />
        {/* Singapore Island */}
        <path
          d={sgIslandPath}
          fill="#F5F2EB"
          stroke="#C9C1B2"
          strokeWidth="2.5"
        />
        {/* Transit & Road Corridors */}
        {sgTransitCorridors.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke="#FFFEFB"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.9"
          />
        ))}
        {sgTransitCorridors.map((d, idx) => (
          <path
            key={`tint-${idx}`}
            d={d}
            fill="none"
            stroke="#0B5D66"
            strokeWidth="1.75"
            strokeDasharray="6 6"
            strokeLinecap="round"
            opacity="0.28"
          />
        ))}
        {/* Neighbourhood labels */}
        {neighbourhoodLabels.map((n) => (
          <text
            key={n.label}
            x={n.x}
            y={n.y}
            textAnchor="middle"
            fill="#6E685C"
            fontSize="14"
            fontWeight="600"
            opacity="0.72"
          >
            {n.label}
          </text>
        ))}
      </svg>

      {/* Top-right Zoom / Reset View toggle */}
      <button
        type="button"
        onClick={() => setZoomedToPins((z) => !z)}
        aria-label={zoomedToPins ? "Show full Singapore" : "Zoom to places"}
        title={zoomedToPins ? "Full Singapore" : "Zoom to places"}
        className="app-press absolute top-3 right-3 z-20 inline-flex h-11 items-center gap-1.5 rounded-full border border-[#C9C1B2] bg-[#FAF8F4]/95 px-3.5 text-xs font-medium text-[var(--iw-brand)] shadow-sm backdrop-blur-xs"
      >
        <LocateFixed className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        <span>{zoomedToPins ? "Full island" : "Focus pins"}</span>
      </button>

      {/* Circular Photo Pin Markers */}
      {projectedPins.map(({ pin, xPct, yPct }) => {
        const isSelected = activePin?.id === pin.id;
        const showPhoto = Boolean(pin.photoUrl && !failedPhotoIds[pin.id]);
        const dotClass = getVerdictDotClass(pin.verdict);

        return (
          <button
            key={pin.id}
            type="button"
            onClick={() => handleSelect(pin.id)}
            style={{
              left: `${xPct}%`,
              top: `${yPct}%`,
              transform: "translate(-50%, -50%)",
            }}
            aria-label={`${pin.name}, matrix score ${Math.round(pin.matrixScore)} out of 100`}
            aria-pressed={isSelected}
            className={`app-press absolute flex flex-col items-center ${
              isSelected ? "z-20 scale-110" : "z-10 hover:z-20"
            }`}
          >
            <span
              className={`relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-[2.5px] bg-[var(--iw-surface)] shadow-md ${
                isSelected
                  ? "border-[var(--iw-brand)] ring-4 ring-[var(--iw-brand)]/25"
                  : "border-[#FFFEFB]"
              }`}
            >
              {showPhoto ? (
                <img
                  src={pin.photoUrl!}
                  alt=""
                  onError={() =>
                    setFailedPhotoIds((prev) => ({ ...prev, [pin.id]: true }))
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-[var(--iw-brand-soft)] font-serif text-sm font-semibold text-[var(--iw-brand)]">
                  {pin.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </span>

            <span
              className={`tabular-nums -mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold shadow-xs ${
                isSelected
                  ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                  : "border-[#C9C1B2] bg-[#FAF8F4]/95 text-[var(--iw-ink)]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  isSelected ? "bg-[#FFFEFB]" : dotClass
                }`}
              />
              <span>{Math.round(pin.matrixScore)}</span>
            </span>
          </button>
        );
      })}

      {/* Floating Bottom Preview Card for Selected Pin */}
      {activePin && (
        <div className="absolute inset-x-3 bottom-3 z-20 rounded-[18px] border border-[#C9C1B2] bg-[#FAF8F4]/96 p-3 shadow-md backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#D5CEC0] bg-[var(--iw-surface-alt)]">
              {activePin.photoUrl && !failedPhotoIds[activePin.id] ? (
                <img
                  src={activePin.photoUrl}
                  alt={activePin.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[var(--iw-brand-soft)] font-serif text-base font-semibold text-[var(--iw-brand)]">
                  {activePin.name.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[#D5CEC0] bg-[var(--iw-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--iw-ink)]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${getVerdictDotClass(activePin.verdict)}`}
                    aria-hidden="true"
                  />
                  {Math.round(activePin.matrixScore)}/100 ·{" "}
                  {activePin.verdictLabel}
                </span>
                {activePin.starRating && (
                  <span className="tabular-nums inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--iw-warn-ink)]">
                    <Star className="h-3 w-3 fill-current" strokeWidth={1.75} aria-hidden="true" />
                    {activePin.starRating}
                  </span>
                )}
              </div>

              <h3 className="mt-1 truncate font-serif text-base font-semibold text-[var(--iw-ink)]">
                {activePin.name}
              </h3>
              <p className="flex items-center gap-1 truncate text-[11px] text-[var(--iw-ink-muted)]">
                <MapPin className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{activePin.address}</span>
              </p>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onVetPlace(activePin)}
              className="app-press flex min-h-[40px] flex-1 items-center justify-center rounded-full bg-[var(--iw-brand)] px-4 text-xs font-medium text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
            >
              Check place
            </button>
            {onComparePlace && (
              <button
                type="button"
                onClick={() => onComparePlace(activePin)}
                className="app-press inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#8E8677] bg-[var(--iw-surface)] px-4 text-xs font-medium text-[var(--iw-brand)]"
              >
                <Compass className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Compare</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
