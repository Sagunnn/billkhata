// The task tracker's data for any screen (Home card, Tasks page), kept in step between them and
// across tabs. Changes save at once (localStorage, see profile.js) and go into backups.
import { useCallback, useEffect, useState } from 'react';
import { loadTasks, saveTasks } from '../lib/profile.js';

export function useTasks() {
  const [state, setState] = useState(loadTasks);
  useEffect(() => {
    const reload = () => setState(loadTasks());
    window.addEventListener('billkhata-tasks', reload);
    window.addEventListener('storage', reload);
    return () => { window.removeEventListener('billkhata-tasks', reload); window.removeEventListener('storage', reload); };
  }, []);
  const update = useCallback((fn) => {
    const next = typeof fn === 'function' ? fn(loadTasks()) : fn;
    saveTasks(next);
    setState(loadTasks());
  }, []);
  return [state, update];
}
