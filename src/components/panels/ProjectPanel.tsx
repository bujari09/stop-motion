import {
  FileArchive,
  FileJson,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Info,
  Layers,
  Monitor,
} from 'lucide-react';
import { getTotalDuration, useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import {
  Button,
  ColorField,
  Field,
  NumberInput,
  PanelSection,
  SegmentedControl,
  Select,
  Slider,
  Switch,
  TextInput,
} from '@/components/ui';
import { CANVAS_PRESETS } from '@/utils/constants';
import { formatTimecode, pluralize } from '@/utils/format';

interface ProjectPanelProps {
  actions: ProjectActions;
}

/** Canvas setup, onion skin, watermark and project-level file actions. */
export function ProjectPanel({ actions }: ProjectPanelProps) {
  const project = useProjectStore((state) => state.project);
  const updateSettings = useProjectStore((state) => state.updateSettings);
  const updateOnionSkin = useProjectStore((state) => state.updateOnionSkin);
  const updateWatermark = useProjectStore((state) => state.updateWatermark);
  const renameProject = useProjectStore((state) => state.renameProject);
  const openModal = useUIStore((state) => state.openModal);

  const { settings } = project;
  const matchingPreset = CANVAS_PRESETS.find(
    (preset) => preset.width === settings.width && preset.height === settings.height,
  );

  return (
    <div>
      <PanelSection title="Project" icon={<Info />}>
        <Field label="Name">
          <TextInput
            value={project.name}
            onChange={(event) => renameProject(event.target.value)}
            aria-label="Project name"
          />
        </Field>

        <dl className="grid grid-cols-2 gap-2 rounded-sm bg-surface-2 p-2.5 text-[11px]">
          <div>
            <dt className="text-faint">Frames</dt>
            <dd className="font-mono text-fg">{project.frames.length}</dd>
          </div>
          <div>
            <dt className="text-faint">Duration</dt>
            <dd className="font-mono text-fg">{formatTimecode(getTotalDuration(project.frames))}</dd>
          </div>
          <div>
            <dt className="text-faint">Text layers</dt>
            <dd className="font-mono text-fg">{project.texts.length}</dd>
          </div>
          <div>
            <dt className="text-faint">Audio</dt>
            <dd className="font-mono text-fg">{pluralize(project.audio.length, 'track')}</dd>
          </div>
        </dl>
      </PanelSection>

      <PanelSection title="Canvas" icon={<Monitor />}>
        <Field label="Preset">
          <Select
            value={matchingPreset?.label ?? 'custom'}
            options={[
              ...CANVAS_PRESETS.map((preset) => ({ label: preset.label, value: preset.label })),
              { label: 'Custom', value: 'custom' },
            ]}
            onChange={(value) => {
              const preset = CANVAS_PRESETS.find((item) => item.label === value);
              if (preset) updateSettings({ width: preset.width, height: preset.height });
            }}
            aria-label="Canvas preset"
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Width">
            <NumberInput
              value={settings.width}
              min={64}
              max={7680}
              step={2}
              suffix="px"
              onChange={(width) => updateSettings({ width })}
            />
          </Field>
          <Field label="Height">
            <NumberInput
              value={settings.height}
              min={64}
              max={4320}
              step={2}
              suffix="px"
              onChange={(height) => updateSettings({ height })}
            />
          </Field>
        </div>

        <Field label="Image fit">
          <SegmentedControl
            aria-label="Image fit"
            value={settings.fit}
            segments={[
              { value: 'contain', label: 'Contain' },
              { value: 'cover', label: 'Cover' },
            ]}
            onChange={(fit) => updateSettings({ fit })}
          />
        </Field>

        <ColorField
          label="Background"
          value={settings.background}
          onChange={(background) => updateSettings({ background })}
        />
      </PanelSection>

      <PanelSection title="Onion skin" icon={<Layers />}>
        <Switch
          checked={settings.onionSkin.enabled}
          onChange={(enabled) => updateOnionSkin({ enabled })}
          label="Enable onion skin"
          description="Blend neighbouring frames over the current one to check registration."
        />

        {settings.onionSkin.enabled && (
          <>
            <Field label="Previous frames">
              <SegmentedControl
                aria-label="Previous frames"
                value={settings.onionSkin.before}
                segments={[
                  { value: 1, label: '1' },
                  { value: 2, label: '2' },
                  { value: 3, label: '3' },
                ]}
                onChange={(before) => updateOnionSkin({ before: before as 1 | 2 | 3 })}
              />
            </Field>

            <Field label="Next frames">
              <SegmentedControl
                aria-label="Next frames"
                value={settings.onionSkin.after}
                segments={[
                  { value: 0, label: '0' },
                  { value: 1, label: '1' },
                  { value: 2, label: '2' },
                  { value: 3, label: '3' },
                ]}
                onChange={(after) => updateOnionSkin({ after: after as 0 | 1 | 2 | 3 })}
              />
            </Field>

            <Slider
              label="Opacity"
              unit="%"
              min={5}
              max={90}
              value={settings.onionSkin.opacity}
              onChange={(opacity) => updateOnionSkin({ opacity })}
            />

            <Switch
              checked={settings.onionSkin.tint}
              onChange={(tint) => updateOnionSkin({ tint })}
              label="Colour tint"
              description="Red for past frames, blue for upcoming ones."
            />
          </>
        )}
      </PanelSection>

      <PanelSection title="Watermark" icon={<ImageIcon />} defaultOpen={false}>
        <Switch
          checked={settings.watermark.enabled}
          onChange={(enabled) => updateWatermark({ enabled })}
          label="Show watermark"
        />

        {settings.watermark.enabled && (
          <>
            <Field label="Text">
              <TextInput
                value={settings.watermark.text}
                onChange={(event) => updateWatermark({ text: event.target.value })}
                placeholder="© Your studio"
              />
            </Field>

            <Field label="Position">
              <Select
                value={settings.watermark.position}
                options={[
                  { label: 'Top left', value: 'top-left' },
                  { label: 'Top right', value: 'top-right' },
                  { label: 'Bottom left', value: 'bottom-left' },
                  { label: 'Bottom right', value: 'bottom-right' },
                  { label: 'Centre', value: 'center' },
                ]}
                onChange={(position) => updateWatermark({ position })}
                aria-label="Watermark position"
              />
            </Field>

            <Slider
              label="Size"
              unit="%"
              min={4}
              max={40}
              value={settings.watermark.size}
              onChange={(size) => updateWatermark({ size })}
            />
            <Slider
              label="Opacity"
              unit="%"
              min={5}
              max={100}
              value={settings.watermark.opacity}
              onChange={(opacity) => updateWatermark({ opacity })}
            />
            <ColorField
              label="Colour"
              value={settings.watermark.color}
              onChange={(color) => updateWatermark({ color })}
            />
          </>
        )}
      </PanelSection>

      <PanelSection title="File" icon={<FolderOpen />}>
        <div className="grid gap-2">
          <Button
            fullWidth
            variant="secondary"
            icon={<FilePlus2 className="size-4" />}
            onClick={actions.newProject}
          >
            New project
          </Button>
          <Button
            fullWidth
            variant="primary"
            icon={<ImageIcon className="size-4" />}
            onClick={() => void actions.pickAndImportImages()}
          >
            Add images
          </Button>
          <Button
            fullWidth
            icon={<FileJson className="size-4" />}
            onClick={() => void actions.saveProject()}
          >
            Save as .smproj
          </Button>
          <Button
            fullWidth
            icon={<FileArchive className="size-4" />}
            onClick={() => void actions.saveProjectArchive()}
          >
            Save as ZIP
          </Button>
          <Button fullWidth variant="ghost" onClick={() => openModal('recent')}>
            Recent projects
          </Button>
        </div>
      </PanelSection>
    </div>
  );
}
