import React from 'react';
import { Camera, ZoomIn, ZoomOut, EyeOff, Download, RefreshCw, X } from 'lucide-react';

interface PhotoModeBarProps {
  selfieMode: boolean;
  filter: string;
  hideUi: boolean;
  onToggleSelfie: () => void;
  onChangeFilter: (f: string) => void;
  onZoom: (delta: number) => void;
  onToggleHideUi: () => void;
  onPose: () => void;
  onSnap: () => void;
  onExit: () => void;
}

const FILTERS = [
  { id: 'none', label: 'Natural' },
  { id: 'sepia(0.45) contrast(1.05)', label: 'Heritage' },
  { id: 'saturate(1.35) contrast(1.08)', label: 'Tropical' },
  { id: 'grayscale(0.95)', label: 'Monochrome' },
];

export const PhotoModeBar: React.FC<PhotoModeBarProps> = ({
  selfieMode,
  filter,
  hideUi,
  onToggleSelfie,
  onChangeFilter,
  onZoom,
  onToggleHideUi,
  onPose,
  onSnap,
  onExit,
}) => {
  if (hideUi) {
    return (
      <div className="fixed bottom-4 right-4 z-40 flex gap-2">
        <button onClick={onSnap} className="px-4 py-2 bg-emerald-800 text-white text-xs font-bold rounded-lg shadow-lg flex items-center gap-1.5">
          <Camera className="w-4 h-4" /> Snap
        </button>
        <button onClick={onToggleHideUi} className="px-3 py-2 bg-stone-900/80 text-white text-xs rounded-lg">
          Show UI
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-stone-900/90 text-white border border-white/15 rounded-xl px-4 py-3 shadow-2xl flex flex-wrap items-center gap-2 max-w-[94vw]">
      <span className="text-xs font-bold text-amber-300 mr-1">Photo Mode</span>
      <button onClick={onToggleSelfie} className={`px-2.5 py-1.5 text-xs rounded-md ${selfieMode ? 'bg-emerald-700' : 'bg-white/10 hover:bg-white/20'}`}>
        {selfieMode ? 'Selfie Cam' : 'Scenic Cam'}
      </button>
      <button onClick={onPose} className="px-2.5 py-1.5 text-xs bg-white/10 hover:bg-white/20 rounded-md flex items-center gap-1">
        <RefreshCw className="w-3 h-3" /> Pose
      </button>
      <button onClick={() => onZoom(-1.5)} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-md" aria-label="Zoom in"><ZoomIn className="w-4 h-4" /></button>
      <button onClick={() => onZoom(1.5)} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-md" aria-label="Zoom out"><ZoomOut className="w-4 h-4" /></button>
      <select
        value={filter}
        onChange={(e) => onChangeFilter(e.target.value)}
        className="bg-stone-800 text-white text-xs px-2 py-1.5 rounded-md border border-white/15"
      >
        {FILTERS.map((f) => (
          <option key={f.id} value={f.id}>{f.label}</option>
        ))}
      </select>
      <button onClick={onToggleHideUi} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-md" title="Hide UI"><EyeOff className="w-4 h-4" /></button>
      <button onClick={onSnap} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-xs font-bold rounded-md flex items-center gap-1.5">
        <Download className="w-3.5 h-3.5" /> Save Photo
      </button>
      <button onClick={onExit} className="p-1.5 bg-white/10 hover:bg-red-600 rounded-md" aria-label="Exit photo mode"><X className="w-4 h-4" /></button>
    </div>
  );
};
