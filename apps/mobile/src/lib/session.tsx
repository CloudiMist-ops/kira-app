import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { clearOfflineCache } from './offline';
import { secureStorage } from './secure-storage';
import { supabase } from './supabase';

type State = { ready: boolean; session: Session | null; recovering: boolean; setRecovering: (v: boolean) => void };
const Context = createContext<State | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);
  const client = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession((old) => {
        if (event === 'INITIAL_SESSION' && !next && globalThis.navigator?.onLine === false) return old;
        if (event === 'SIGNED_OUT') clearOfflineCache(true);
        if (old && old.user.id !== next?.user.id) { clearOfflineCache(true); client.clear(); } // never show one person's figures to the next
        return next;
      });
      if (event === 'INITIAL_SESSION') setReady(true);
    });
    // Without a connection an expired login cannot be renewed; show the saved figures anyway.
    if (globalThis.navigator?.onLine === false) {
      void secureStorage.getItem('olw-auth').then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Session) : null;
        if (saved?.user) { setSession((old) => old ?? saved); setReady(true); }
      }).catch(() => {});
    }
    return () => data.subscription.unsubscribe();
  }, [client]);

  return <Context value={{ ready, session, recovering, setRecovering }}>{children}</Context>;
}

export function useSession() {
  const value = use(Context);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}
export function useUserId() {
  const { session } = useSession();
  return session?.user.id ?? '';
}
