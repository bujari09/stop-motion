import { Music, Play, Plus, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import { audioEngine } from '@/services/audioEngine';
import { Button, EmptyState, IconButton, PanelSection } from '@/components/ui';
import { formatSeconds } from '@/utils/format';
import { cn } from '@/utils/cn';

interface AudioPanelProps {
  actions: ProjectActions;
}

/** Audio track list. Trim/fade controls live in the properties panel. */
export function AudioPanel({ actions }: AudioPanelProps) {
  const tracks = useProjectStore((state) => state.project.audio);
  const updateAudioTrack = useProjectStore((state) => state.updateAudioTrack);
  const deleteAudioTrack = useProjectStore((state) => state.deleteAudioTrack);

  const selection = useUIStore((state) => state.selection);
  const select = useUIStore((state) => state.select);
  const selectedId = selection.kind === 'audio' ? selection.id : null;

  return (
    <div>
      <PanelSection title="Audio tracks" icon={<Music />}>
        <Button
          fullWidth
          variant="primary"
          icon={<Plus className="size-4" />}
          onClick={() => void actions.pickAndAddAudio()}
        >
          Add audio
        </Button>

        {tracks.length === 0 ? (
          <EmptyState
            compact
            icon={<Music />}
            title="No audio yet"
            description="Drop an MP3, WAV or OGG anywhere in the window, or use the button above."
          />
        ) : (
          <ul className="space-y-1.5">
            {tracks.map((track) => {
              const active = track.id === selectedId;
              return (
                <li key={track.id}>
                  <div
                    className={cn(
                      'flex items-center gap-1.5 rounded-sm border px-2 py-1.5 transition-colors',
                      active
                        ? 'border-accent bg-accent-soft/40'
                        : 'border-line bg-surface-2 hover:border-line',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => select({ kind: 'audio', id: track.id })}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-xs font-medium text-fg">
                        {track.name}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-faint">
                        {formatSeconds(track.trimStart)} – {formatSeconds(track.trimEnd)} · vol{' '}
                        {track.volume}%{track.loop ? ' · loop' : ''}
                      </span>
                    </button>

                    <IconButton
                      label="Preview"
                      icon={<Play />}
                      size="xs"
                      showTooltip={false}
                      onClick={() => void audioEngine.previewTrack(track)}
                    />
                    <IconButton
                      label={track.muted ? 'Unmute' : 'Mute'}
                      icon={track.muted ? <VolumeX /> : <Volume2 />}
                      size="xs"
                      showTooltip={false}
                      onClick={() => updateAudioTrack(track.id, { muted: !track.muted }, {})}
                    />
                    <IconButton
                      label="Remove track"
                      icon={<Trash2 />}
                      size="xs"
                      showTooltip={false}
                      className="hover:bg-danger hover:text-white"
                      onClick={() => {
                        deleteAudioTrack(track.id);
                        if (active) select({ kind: 'none' });
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <p className="text-[11px] leading-relaxed text-faint">
          Tracks are mixed into MP4 exports with their trim, fades and volume applied.
        </p>
      </PanelSection>
    </div>
  );
}
