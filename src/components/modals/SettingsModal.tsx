import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { useProjectStore } from '@/store/projectStore';
import { assetStore } from '@/services/assetStore';
import { thumbnails } from '@/services/thumbnails';
import { clearAutosave } from '@/services/projectIO';
import { releaseFFmpeg } from '@/services/ffmpeg';
import { Button, Field, Modal, SegmentedControl, Slider, Switch } from '@/components/ui';
import { audioEngine } from '@/services/audioEngine';
import { formatBytes } from '@/utils/format';

/** Application preferences and storage maintenance. */
export function SettingsModal() {
  const open = useUIStore((state) => state.modal === 'settings');
  const closeModal = useUIStore((state) => state.closeModal);
  const theme = useUIStore((state) => state.theme);
  const setTheme = useUIStore((state) => state.setTheme);
  const snapEnabled = useUIStore((state) => state.snapEnabled);
  const setSnapEnabled = useUIStore((state) => state.setSnapEnabled);
  const restoreSession = useUIStore((state) => state.restoreSession);
  const setRestoreSession = useUIStore((state) => state.setRestoreSession);
  const timelineZoom = useUIStore((state) => state.timelineZoom);
  const setTimelineZoom = useUIStore((state) => state.setTimelineZoom);
  const resetProject = useProjectStore((state) => state.resetProject);

  const [volume, setVolume] = useState(100);

  const assets = assetStore.list();
  const totalBytes = assets.reduce((sum, asset) => sum + asset.size, 0);

  const clearStorage = () => {
    audioEngine.dispose();
    assetStore.clear();
    thumbnails.clear();
    clearAutosave();
    releaseFFmpeg();
    resetProject();
    closeModal();
  };

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="Settings"
      description="Preferences are stored on this device."
      size="sm"
      footer={<Button onClick={closeModal}>Done</Button>}
    >
      <div className="space-y-5">
        <Field label="Appearance">
          <SegmentedControl
            aria-label="Theme"
            value={theme}
            segments={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            onChange={setTheme}
          />
        </Field>

        <Slider
          label="Timeline zoom"
          min={0.5}
          max={2.5}
          step={0.25}
          value={timelineZoom}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={setTimelineZoom}
        />

        <Slider
          label="Master volume"
          unit="%"
          min={0}
          max={100}
          value={volume}
          onChange={(value) => {
            setVolume(value);
            audioEngine.setMasterVolume(value / 100);
          }}
        />

        <Switch
          checked={snapEnabled}
          onChange={setSnapEnabled}
          label="Snap timeline"
          description="Align drags to frame boundaries."
        />

        <Switch
          checked={restoreSession}
          onChange={setRestoreSession}
          label="Restore last session"
          description="Reopen your previous project on startup. Turn off to always start blank."
        />

        <div className="rounded-md border border-line bg-surface-2 p-3">
          <p className="text-xs font-medium text-fg">Local storage</p>
          <p className="mt-0.5 text-[11px] text-faint">
            {assets.length} asset{assets.length === 1 ? '' : 's'} · {formatBytes(totalBytes)} held in
            IndexedDB for autosave and recovery.
          </p>
          <Button
            variant="danger"
            size="sm"
            className="mt-2.5"
            icon={<Trash2 className="size-3.5" />}
            onClick={clearStorage}
          >
            Clear all local data
          </Button>
        </div>
      </div>
    </Modal>
  );
}
