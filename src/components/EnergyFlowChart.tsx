import React, { useState } from 'react';
import type { CuratedTrack } from '../types';

interface EnergyFlowChartProps {
  tracks: CuratedTrack[];
  targetEnergy: number;
  activeTrackId: string | null;
  onSelectTrack: (track: CuratedTrack) => void;
}

export const EnergyFlowChart: React.FC<EnergyFlowChartProps> = ({
  tracks,
  targetEnergy,
  activeTrackId,
  onSelectTrack,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (tracks.length === 0) return null;

  const width = 760;
  const height = 136;
  const padX = 28;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const minY = 25;
  const maxY = 95;

  const toY = (energy: number) => {
    const clamped = Math.min(maxY, Math.max(minY, energy));
    const ratio = (clamped - minY) / (maxY - minY);
    return padTop + plotH - ratio * plotH;
  };

  const toX = (idx: number) => {
    if (tracks.length === 1) return padX + plotW / 2;
    return padX + (idx / (tracks.length - 1)) * plotW;
  };

  const bandTop = toY(Math.min(maxY, targetEnergy + 12));
  const bandBottom = toY(Math.max(minY, targetEnergy - 12));
  const targetY = toY(targetEnergy);

  const points = tracks.map((t, i) => ({
    x: toX(i),
    y: toY(t.energy),
    track: t,
    index: i,
  }));

  // Smooth quadratic/cubic path
  let pathD = '';
  points.forEach((pt, i) => {
    if (i === 0) {
      pathD += `M ${pt.x} ${pt.y}`;
    } else {
      const prev = points[i - 1];
      const midX = (prev.x + pt.x) / 2;
      pathD += ` C ${midX} ${prev.y}, ${midX} ${pt.y}, ${pt.x} ${pt.y}`;
    }
  });

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#F3F4F6]">
            Steady Energy &amp; Pacing Contour
          </h3>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            Target steady zone ({Math.max(30, targetEnergy - 12)}%–{Math.min(92, targetEnergy + 12)}%) balancing upbeat grooves with chill transitions
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-[#9CA3AF]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E5A93C]" aria-hidden="true" />
            Upbeat groove
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#64748B]" aria-hidden="true" />
            Chill transition
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[136px] min-w-[520px] select-none"
          role="img"
          aria-label="Playlist energy and tempo flow chart"
        >
          {/* Steady target band */}
          <rect
            x={padX}
            y={bandTop}
            width={plotW}
            height={Math.max(4, bandBottom - bandTop)}
            rx={4}
            fill="rgba(229, 169, 60, 0.08)"
          />
          <line
            x1={padX}
            y1={targetY}
            x2={padX + plotW}
            y2={targetY}
            stroke="rgba(229, 169, 60, 0.35)"
            strokeDasharray="4 4"
            strokeWidth={1}
          />

          {/* Connecting energy curve */}
          <path
            d={pathD}
            fill="none"
            stroke="rgba(243, 244, 246, 0.32)"
            strokeWidth={2}
          />

          {/* Track nodes */}
          {points.map((pt) => {
            const isUpbeat = pt.track.role === 'upbeat';
            const isActive = pt.track.id === activeTrackId;
            const isHovered = hoveredIdx === pt.index;
            return (
              <g
                key={pt.track.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(pt.index)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectTrack(pt.track)}
              >
                {/* Invisible hit target for easy clicking */}
                <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />

                {isActive && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={9}
                    fill="none"
                    stroke="#E5A93C"
                    strokeWidth={1.5}
                    opacity={0.65}
                  />
                )}

                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive || isHovered ? 5.5 : 4.2}
                  fill={isUpbeat ? '#E5A93C' : '#64748B'}
                  stroke="#12151C"
                  strokeWidth={1.5}
                />

                <text
                  x={pt.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-[#6B7280] text-[10px]"
                  style={{ fontFamily: 'JetBrains Mono, monospace' }}
                >
                  {String(pt.index + 1).padStart(2, '0')}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 min-h-[20px] flex items-center justify-between text-xs text-[#9CA3AF]">
        {hoveredPoint ? (
          <div className="flex items-center gap-2 truncate">
            <span className="font-mono-tabular text-[#E5A93C]">
              #{String(hoveredPoint.index + 1).padStart(2, '0')}
            </span>
            <span className="font-medium text-[#F3F4F6] truncate">
              {hoveredPoint.track.title} — {hoveredPoint.track.artist}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {hoveredPoint.track.energy}% energy · {hoveredPoint.track.bpm} BPM
            </span>
          </div>
        ) : (
          <span>Click any node along the contour to jump straight to that track.</span>
        )}
      </div>
    </div>
  );
};
