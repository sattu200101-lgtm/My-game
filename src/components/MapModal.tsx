import React from 'react';
import { WORLD_ZONES } from '../game/gameEngine';
import { HudSnapshot } from '../game/types';

interface MapModalProps {
  hud: HudSnapshot;
  onClose: () => void;
}

export const MapModal: React.FC<MapModalProps> = ({ hud, onClose }) => {
  // World coords range roughly [-200..200] in X and [-200..60] in Z
  const toMapX = (wx: number) => ((wx + 190) / 380) * 600;
  const toMapY = (wz: number) => ((wz + 195) / 250) * 440;

  const px = toMapX(hud.playerPos.x);
  const py = toMapY(hud.playerPos.z);

  const objPos = hud.activeObjective?.targetPos;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-[#0b120f] border border-stone-700 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800 bg-[#080d0b]">
          <div>
            <h2 className="font-display text-xl font-bold text-amber-400 tracking-wider">UNCHARTED BASIN TOPOGRAPHY</h2>
            <p className="text-xs text-stone-400">
              Discovered Regions: {hud.discoveredZones.length}/{WORLD_ZONES.length} · Current: {hud.zoneName}
            </p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-xs uppercase tracking-widest text-stone-200 cursor-pointer"
          >
            Close [M]
          </button>
        </div>

        <div className="p-6 flex flex-col md:flex-row gap-6 items-center">
          <svg
            viewBox="0 0 600 440"
            className="w-full max-w-[600px] bg-[#060c09] border border-stone-800 rounded"
          >
            {/* Grid */}
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#18261e" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="600" height="440" fill="url(#grid)" />

            {/* River Path */}
            <path
              d={`M 0 ${toMapY(-44)} Q 180 ${toMapY(-50)}, 300 ${toMapY(-44)} T 600 ${toMapY(-40)}`}
              fill="none"
              stroke="#1d6575"
              strokeWidth="12"
              strokeOpacity="0.65"
            />

            {/* Zones (Fog of war reveals discovered or active objective zone) */}
            {WORLD_ZONES.map((z) => {
              const cx = toMapX(z.center.x);
              const cy = toMapY(z.center.z);
              const discovered = hud.discoveredZones.includes(z.id);
              return (
                <g key={z.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={z.radius * 1.15}
                    fill={discovered ? z.color : '#1c2420'}
                    fillOpacity={discovered ? 0.16 : 0.45}
                    stroke={discovered ? z.color : '#334139'}
                    strokeWidth="1.5"
                    strokeDasharray={discovered ? undefined : '4 4'}
                  />
                  <text
                    x={cx}
                    y={cy - z.radius * 0.7}
                    textAnchor="middle"
                    fill={discovered ? '#e7e5e4' : '#64748b'}
                    fontSize="10"
                    fontFamily="Inter, sans-serif"
                    fontWeight="600"
                  >
                    {discovered ? z.name : 'Unexplored Region'}
                  </text>
                </g>
              );
            })}

            {/* Objective Marker */}
            {objPos && (
              <g>
                <circle
                  cx={toMapX(objPos.x)}
                  cy={toMapY(objPos.z)}
                  r="8"
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="2"
                />
                <circle cx={toMapX(objPos.x)} cy={toMapY(objPos.z)} r="3" fill="#fbbf24" />
              </g>
            )}

            {/* Player Aarav Marker */}
            <g transform={`translate(${px}, ${py})`}>
              <circle r="6" fill="#34d399" stroke="#022c22" strokeWidth="2" />
              <text y="-10" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontWeight="700">
                AARAV
              </text>
            </g>
          </svg>

          <div className="flex-1 space-y-3 text-xs text-stone-300">
            <div className="p-3 rounded bg-[#111b17] border border-stone-800">
              <div className="text-amber-400 font-bold uppercase tracking-wider mb-1">Active Objective</div>
              <div className="text-sm text-stone-100 font-semibold">{hud.activeObjective?.title}</div>
              <p className="text-stone-400 mt-1">{hud.activeObjective?.description}</p>
            </div>
            <div className="p-3 rounded bg-[#111b17] border border-stone-800 space-y-1.5">
              <div className="font-bold text-stone-200 uppercase tracking-wider">Map Legend</div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" /> Aarav (Current Position)
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full border-2 border-amber-400 inline-block" /> Active Mission Target
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-2 bg-[#1d6575] inline-block" /> Jungle River & Bridge
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
