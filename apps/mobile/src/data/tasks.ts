import type { DateStr, TaskData } from '@olw/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { putEvent, removeEvent } from '@/lib/drive';
import { addToOutbox, dropFromOutbox, isNetworkError, pushTask } from '@/lib/offline';
import { useUserId } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { usePlanner, type PlannerItem } from './life';

export type Task = Omit<PlannerItem, 'data'> & { data: TaskData };
export const useTasks = () => usePlanner('task') as ReturnType<typeof usePlanner> & { data: Task[] | undefined };

export interface NewTask { title: string; on_date: DateStr; data: TaskData; shared: boolean }

/** Tasks work without a connection: the list changes at once and the change is sent later. */
export function useTaskActions() {
  const user = useUserId(); const client = useQueryClient();
  const change = (fn: (list: Task[]) => Task[]) => client.setQueryData<Task[]>(['planner', 'task'], (old) => fn(old ?? []));
  const write = async (task: Task, prevGcal?: boolean) => {
    const row = { id: task.id, user_id: task.user_id, kind: 'task', title: task.title, on_date: task.on_date, data: task.data as Record<string, unknown> & { gcal?: boolean }, visibility: task.visibility };
    change((list) => [...list.filter((t) => t.id !== task.id), task]);
    const { error } = task.mine ? await pushTask(row) : await supabase.from('planner_items').update({ data: row.data }).eq('id', task.id).select('id').single();
    if (error && isNetworkError(error) && task.mine) { addToOutbox({ kind: 'task', user, id: task.id, row, prevGcal }); return { queued: true }; }
    if (error) { void client.invalidateQueries({ queryKey: ['planner', 'task'] }); throw error; }
    return { queued: false };
  };
  return {
    add: useMutation({
      mutationFn: async (t: NewTask) => {
        const id = Crypto.randomUUID();
        const { queued } = await write({ id, user_id: user, kind: 'task', title: t.title, on_date: t.on_date, done: false, data: t.data, visibility: t.shared ? 'shared' : 'private', mine: true });
        // The task is saved even if Google does not answer; the message says so.
        if (!queued && t.data.gcal) await putEvent(id);
      },
    }),
    save: useMutation({
      mutationFn: async (task: Task) => {
        const prev = client.getQueryData<Task[]>(['planner', 'task'])?.find((t) => t.id === task.id);
        const { queued } = await write(task, prev?.data.gcal);
        if (!queued && task.mine) {
          const changedDetails = !prev || prev.title !== task.title || prev.on_date !== task.on_date || prev.data.time !== task.data.time || prev.data.repeat !== task.data.repeat || prev.data.remind !== task.data.remind || prev.data.gcal !== task.data.gcal;
          if (changedDetails && task.data.gcal) await putEvent(task.id).catch(() => {});
          else if (prev?.data.gcal && !task.data.gcal) await removeEvent(task.id).catch(() => {});
        }
      },
    }),
    remove: useMutation({
      mutationFn: async (task: Task) => {
        change((list) => list.filter((t) => t.id !== task.id));
        const { error } = await supabase.from('planner_items').delete().eq('id', task.id);
        if (error && isNetworkError(error) && task.mine) {
          addToOutbox({ kind: 'task-delete', user, id: task.id, title: task.title, gcal: !!task.data.gcal });
          return;
        }
        dropFromOutbox(task.id);
        if (error) { void client.invalidateQueries({ queryKey: ['planner', 'task'] }); throw error; }
        if (task.data.gcal) await removeEvent(task.id);
      },
    }),
  };
}

