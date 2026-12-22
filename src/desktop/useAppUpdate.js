import { useEffect, useState } from 'react';
import { api, isDesktop } from '../api.js';

const failed = error => ({ status: 'error', message: error.message });

export function useAppUpdate(settingsOpen) {
  const [state, setState] = useState({ status: 'idle', currentVersion: '', progress: null });
  const merge = patch => setState(current => ({ ...current, ...patch }));

  useEffect(() => {
    if (!settingsOpen || !isDesktop || state.currentVersion) return;
    api.updateInfo().then(merge).catch(error => merge(failed(error)));
  }, [settingsOpen, state.currentVersion]);
  useEffect(() => isDesktop ? api.onUpdateProgress(progress => merge({ status: 'downloading', progress })) : undefined, []);

  async function check() {
    merge({ status: 'checking', message: '', progress: null });
    try {
      const result = await api.checkForUpdate();
      merge({ ...result, status: result.available ? 'available' : 'current' });
    } catch (error) { merge(failed(error)); }
  }
  async function download() {
    merge({ status: 'downloading', progress: { percent: 0 } });
    try {
      const result = await api.downloadUpdate();
      merge({ ...result, status: 'downloaded', progress: { percent: 100 } });
    } catch (error) { merge(failed(error)); }
  }
  return {
    state, check, download,
    openDownloaded: () => api.openUpdate().catch(error => merge(failed(error))),
    openReleasePage: () => api.openUpdateRelease().catch(error => merge(failed(error))),
  };
}
