import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileArchive, Film, Image as ImageIcon, Loader2, X } from 'lucide-react';
import type { ExportFormat, ExportSettings } from '@/types';
import { FPS_OPTIONS } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import { estimateExport } from '@/services/exportService';
import {
  Button,
  Field,
  Modal,
  Progress,
  SegmentedControl,
  Select,
  Switch,
  TextInput,
} from '@/components/ui';
import { EXPORT_PRESETS } from '@/utils/constants';
import { createExportSettings } from '@/utils/factories';
import { formatTimecode, pluralize } from '@/utils/format';
import { cn } from '@/utils/cn';

interface ExportModalProps {
  actions: ProjectActions;
}

const FORMAT_INFO: Record<ExportFormat, { label: string; icon: typeof Film; blurb: string }> = {
  mp4: {
    label: 'MP4',
    icon: Film,
    blurb: 'H.264 video with audio. Best for sharing and playback everywhere.',
  },
  gif: {
    label: 'GIF',
    icon: ImageIcon,
    blurb: 'Looping animation with an optimised palette. Capped at 1280px wide.',
  },
  zip: {
    label: 'Frame pack',
    icon: FileArchive,
    blurb: 'One rendered PNG per timeline frame, zipped.',
  },
  png: {
    label: 'PNG sequence',
    icon: FileArchive,
    blurb: 'Frames sampled at the export frame rate — ready for another editor.',
  },
};

/** Export dialog: presets, format options, live estimate and render progress. */
export function ExportModal({ actions }: ExportModalProps) {
  const open = useUIStore((state) => state.modal === 'export');
  const closeModal = useUIStore((state) => state.closeModal);
  const progress = useUIStore((state) => state.exportProgress);
  const resetProgress = useUIStore((state) => state.resetExportProgress);
  const project = useProjectStore((state) => state.project);

  const [settings, setSettings] = useState<ExportSettings>(() => createExportSettings(project));
  /** Once the user decides about audio, stop re-deriving the flag for them. */
  const audioChoiceMade = useRef(false);

  // Re-seed from the project each time the dialog opens: tracks added after the
  // dialog's state was created must still be included by default.
  useEffect(() => {
    if (!open) return;
    setSettings((current) => ({
      ...current,
      filename: current.filename || project.name,
      includeAudio: audioChoiceMade.current
        ? current.includeAudio && project.audio.length > 0
        : project.audio.length > 0,
    }));
    resetProgress();
  }, [open, project.name, project.audio.length, resetProgress]);

  const busy =
    progress.stage === 'preparing' ||
    progress.stage === 'rendering' ||
    progress.stage === 'encoding' ||
    progress.stage === 'packaging';

  const estimate = useMemo(() => estimateExport(project, settings), [project, settings]);
  const patch = (value: Partial<ExportSettings>) =>
    setSettings((current) => ({ ...current, ...value }));

  const info = FORMAT_INFO[settings.format];

  return (
    <Modal
      open={open}
      onClose={closeModal}
      dismissible={!busy}
      title="Export"
      description="Everything renders locally in your browser — nothing is uploaded."
      size="md"
      footer={
        <>
          {busy ? (
            <Button variant="ghost" icon={<X className="size-4" />} onClick={actions.cancelExport}>
              Cancel render
            </Button>
          ) : (
            <Button variant="ghost" onClick={closeModal}>
              Close
            </Button>
          )}
          <Button
            variant="primary"
            loading={busy}
            icon={busy ? <Loader2 className="size-4" /> : <Download className="size-4" />}
            disabled={project.frames.length === 0}
            onClick={() => void actions.exportProject(settings)}
          >
            {busy ? 'Rendering…' : `Export ${info.label}`}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Presets ------------------------------------------------------- */}
        <div>
          <p className="mb-2 text-[11px] font-medium tracking-wide text-muted uppercase">Presets</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {EXPORT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                onClick={() => patch(preset.settings)}
                className={cn(
                  'rounded-md border border-line bg-surface-2 p-2.5 text-left transition-colors',
                  'hover:border-accent disabled:pointer-events-none disabled:opacity-50',
                )}
              >
                <span className="block text-xs font-medium text-fg">{preset.label}</span>
                <span className="block text-[10px] leading-tight text-faint">
                  {preset.description}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Format -------------------------------------------------------- */}
        <Field label="Format">
          <SegmentedControl
            aria-label="Export format"
            value={settings.format}
            segments={(Object.keys(FORMAT_INFO) as ExportFormat[]).map((format) => ({
              value: format,
              label: FORMAT_INFO[format].label,
            }))}
            onChange={(format) => patch({ format })}
          />
          <p className="mt-1.5 text-[11px] text-faint">{info.blurb}</p>
        </Field>

        {/* Options ------------------------------------------------------- */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Resolution">
            <Select
              value={settings.resolution}
              options={[
                { label: 'Project size', value: 'source' },
                { label: '720p', value: '720p' },
                { label: '1080p', value: '1080p' },
                { label: '4K', value: '4k' },
              ]}
              onChange={(resolution) => patch({ resolution })}
              aria-label="Resolution"
            />
          </Field>

          <Field label="Frame rate">
            <Select
              value={settings.fps}
              options={FPS_OPTIONS.map((fps) => ({ label: `${fps} fps`, value: fps }))}
              onChange={(fps) => patch({ fps })}
              disabled={settings.format === 'zip'}
              aria-label="Frame rate"
            />
          </Field>

          <Field label="Quality">
            <Select
              value={settings.quality}
              options={[
                { label: 'Draft', value: 'low' },
                { label: 'Good', value: 'medium' },
                { label: 'High', value: 'high' },
                { label: 'Maximum', value: 'max' },
              ]}
              onChange={(quality) => patch({ quality })}
              aria-label="Quality"
            />
          </Field>

          <Field label="File name">
            <TextInput
              value={settings.filename}
              onChange={(event) => patch({ filename: event.target.value })}
              placeholder="my-animation"
              aria-label="File name"
            />
          </Field>
        </div>

        <div className="space-y-2.5 rounded-md border border-line bg-surface-2 p-3">
          <Switch
            checked={settings.includeOverlays}
            onChange={(includeOverlays) => patch({ includeOverlays })}
            label="Include text, effects and watermark"
            description="Turn off to export the raw adjusted frames."
          />
          {settings.format === 'mp4' && (
            <Switch
              checked={settings.includeAudio}
              onChange={(includeAudio) => {
                audioChoiceMade.current = true;
                patch({ includeAudio });
              }}
              disabled={project.audio.length === 0}
              label="Mix in audio"
              description={
                project.audio.length === 0
                  ? 'No audio tracks in this project.'
                  : `${pluralize(project.audio.length, 'track')} will be mixed.`
              }
            />
          )}
          {settings.format === 'gif' && (
            <Switch
              checked={settings.loop}
              onChange={(loop) => patch({ loop })}
              label="Loop forever"
            />
          )}
        </div>

        {/* Estimate ------------------------------------------------------ */}
        <dl className="grid grid-cols-3 gap-2 rounded-md bg-surface-2 p-3 text-[11px]">
          <div>
            <dt className="text-faint">Output size</dt>
            <dd className="font-mono text-fg">
              {estimate.width}×{estimate.height}
            </dd>
          </div>
          <div>
            <dt className="text-faint">Duration</dt>
            <dd className="font-mono text-fg">{formatTimecode(estimate.durationMs)}</dd>
          </div>
          <div>
            <dt className="text-faint">Rendered frames</dt>
            <dd className="font-mono text-fg">{estimate.sampleCount}</dd>
          </div>
        </dl>

        {/* Progress ------------------------------------------------------ */}
        {progress.stage !== 'idle' && (
          <Progress
            value={progress.progress}
            label={progress.message || 'Working…'}
            detail={
              progress.stage === 'error'
                ? 'Export failed — check the notification for details.'
                : undefined
            }
            indeterminate={progress.stage === 'preparing'}
          />
        )}
      </div>
    </Modal>
  );
}
