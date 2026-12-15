import { useCallback, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { normalizeMemberStatus } from '../lib/calculations';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import {
  CaixinhaConfig,
  CaixinhaExpense,
  CaixinhaMember,
  MemberEntry,
  MemberStatus,
  MonthSummary,
} from '../types/caixinha';

const DEFAULT_CAIXINHA_ID = 'caixinha-oeste-rj4';

export interface AuthStatusInfo {
  envConfigured: boolean;
  passwordClaimed: boolean;
  isAdmin: boolean;
  usernameHint: string;
}

interface ServerSnapshotResponse {
  version: number;
  isAdmin: boolean;
  config: CaixinhaConfig;
  members: CaixinhaMember[];
  summaries: Record<string, MonthSummary>;
  expenses: CaixinhaExpense[];
}

const EMPTY_CONFIG: CaixinhaConfig = {
  id: DEFAULT_CAIXINHA_ID,
  ownerId: 'viewer',
  name: 'Caixinha Oeste RJ4',
  initialBalance: 0,
  startMonth: '2025-09',
};

export function useCaixinhaStore() {
  // Hold ADM Bearer token strictly in memory (never in localStorage or sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const adminTokenRef = useRef<string | null>(null);
  adminTokenRef.current = adminToken;

  const [authStatus, setAuthStatus] = useState<AuthStatusInfo>({
    envConfigured: false,
    passwordClaimed: false,
    isAdmin: false,
    usernameHint: 'ADM',
  });
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [hasCloudData, setHasCloudData] = useState(false);
  const [cloudSaving, setCloudSaving] = useState(false);

  const [config, setConfig] = useState<CaixinhaConfig>(EMPTY_CONFIG);
  const [members, setMembers] = useState<CaixinhaMember[]>([]);
  const [summaries, setSummaries] = useState<Record<string, MonthSummary>>({});
  const [expenses, setExpenses] = useState<CaixinhaExpense[]>([]);

  const isAdmin = Boolean(adminToken && authStatus.isAdmin);
  const isCloudMode = Boolean(user && hasCloudData);

  const applyServerSnapshot = useCallback((data: ServerSnapshotResponse) => {
    setConfig(data.config);
    setMembers(
      data.members.map((m) => ({
        ...m,
        status: normalizeMemberStatus(m.status),
      }))
    );
    setSummaries(data.summaries || {});
    setExpenses(data.expenses || []);
    setAuthStatus((prev) => ({
      ...prev,
      isAdmin: Boolean(data.isAdmin),
    }));
  }, []);

  const fetchAuthStatus = useCallback(async (tokenOverride?: string | null) => {
    const token = tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    try {
      const res = await fetch('/api/auth/status', { headers });
      if (res.ok) {
        const json = (await res.json()) as AuthStatusInfo;
        setAuthStatus(json);
        if (token && !json.isAdmin) {
          setAdminToken(null);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchCaixinha = useCallback(
    async (tokenOverride?: string | null) => {
      const token = tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      try {
        const res = await fetch('/api/caixinha', { headers, cache: 'no-store' });
        if (!res.ok) {
          throw new Error('Falha ao carregar os dados online da Caixinha.');
        }
        const data = (await res.json()) as ServerSnapshotResponse;
        applyServerSnapshot(data);
        setActionError(null);
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Erro ao carregar dados online.'
        );
      } finally {
        setInitialLoading(false);
      }
    },
    [applyServerSnapshot]
  );

  // Initial load + SSE live online subscription + periodic fallback sync
  useEffect(() => {
    void fetchAuthStatus();
    void fetchCaixinha();

    const eventSource = new EventSource('/api/caixinha/stream');
    eventSource.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type?: string };
        if (msg.type === 'updated') {
          void fetchCaixinha();
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    const pollInterval = window.setInterval(() => {
      void fetchCaixinha();
    }, 15000);

    return () => {
      eventSource.close();
      window.clearInterval(pollInterval);
    };
  }, [fetchAuthStatus, fetchCaixinha]);

  // Optional Firebase Google Auth listener for ADM cloud backup
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await testConnection();
        try {
          const snap = await getDocs(
            query(collection(db, 'caixinhas'), where('ownerId', '==', nextUser.uid), limit(1))
          );
          setHasCloudData(!snap.empty);
        } catch {
          setHasCloudData(false);
        }
      } else {
        setHasCloudData(false);
      }
    });
    return unsub;
  }, []);

  const loginAdmin = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const json = (await res.json()) as {
          token?: string;
          error?: string;
          needsSetup?: boolean;
        };
        if (!res.ok || !json.token) {
          if (json.needsSetup) {
            await fetchAuthStatus(null);
          }
          return { ok: false, error: json.error || 'Usuário ou senha inválidos.' };
        }
        adminTokenRef.current = json.token;
        setAdminToken(json.token);
        setAuthStatus((prev) => ({ ...prev, isAdmin: true, passwordClaimed: true }));
        await fetchCaixinha(json.token);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erro de conexão ao autenticar.' };
      }
    },
    [fetchAuthStatus, fetchCaixinha]
  );

  const setupAdminPassword = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const json = (await res.json()) as { token?: string; error?: string };
        if (!res.ok || !json.token) {
          return { ok: false, error: json.error || 'Não foi possível configurar a senha.' };
        }
        adminTokenRef.current = json.token;
        setAdminToken(json.token);
        setAuthStatus((prev) => ({ ...prev, isAdmin: true, passwordClaimed: true }));
        await fetchCaixinha(json.token);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erro de conexão ao salvar senha.' };
      }
    },
    [fetchCaixinha]
  );

  const logoutAdmin = useCallback(async () => {
    adminTokenRef.current = null;
    setAdminToken(null);
    setAuthStatus((prev) => ({ ...prev, isAdmin: false }));
    await fetchCaixinha(null);
  }, [fetchCaixinha]);

  const mutateServer = useCallback(
    async (url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown) => {
      const token = adminTokenRef.current;
      if (!token) {
        setActionError('Entre como usuário ADM para editar.');
        return;
      }
      setSaving(true);
      setActionError(null);
      try {
        const res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        if (res.status === 401) {
          adminTokenRef.current = null;
          setAdminToken(null);
          setAuthStatus((prev) => ({ ...prev, isAdmin: false }));
          await fetchCaixinha(null);
          setActionError('Sessão ADM expirada. Entre novamente.');
          return;
        }
        const json = (await res.json()) as ServerSnapshotResponse & { error?: string };
        if (!res.ok) {
          setActionError(json.error || 'Erro ao salvar alteração online.');
          return;
        }
        applyServerSnapshot(json);
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Erro de rede ao salvar alteração.'
        );
      } finally {
        setSaving(false);
      }
    },
    [applyServerSnapshot, fetchCaixinha]
  );

  const updateMemberCell = useCallback(
    async (memberId: string, monthKey: string, entry: MemberEntry | null) => {
      await mutateServer(
        `/api/caixinha/members/${encodeURIComponent(memberId)}/cell`,
        'PUT',
        { monthKey, entry }
      );
    },
    [mutateServer]
  );

  const updateMemberStatus = useCallback(
    async (memberId: string, status: MemberStatus) => {
      await mutateServer(
        `/api/caixinha/members/${encodeURIComponent(memberId)}/status`,
        'PATCH',
        { status }
      );
    },
    [mutateServer]
  );

  const upsertMember = useCallback(
    async (payload: {
      id?: string;
      name: string;
      matricula: string;
      status: MemberStatus;
    }) => {
      if (payload.id) {
        await mutateServer(
          `/api/caixinha/members/${encodeURIComponent(payload.id)}`,
          'PUT',
          { name: payload.name, matricula: payload.matricula, status: payload.status }
        );
      } else {
        await mutateServer('/api/caixinha/members', 'POST', payload);
      }
    },
    [mutateServer]
  );

  const deleteMember = useCallback(
    async (memberId: string) => {
      await mutateServer(
        `/api/caixinha/members/${encodeURIComponent(memberId)}`,
        'DELETE'
      );
    },
    [mutateServer]
  );

  const updateMonthSummary = useCallback(
    async (
      monthKey: string,
      patch: Partial<Pick<MonthSummary, 'extras' | 'juros' | 'notes'>>
    ) => {
      await mutateServer(
        `/api/caixinha/summaries/${encodeURIComponent(monthKey)}`,
        'PUT',
        patch
      );
    },
    [mutateServer]
  );

  const addExpense = useCallback(
    async (payload: {
      monthKey: string;
      description: string;
      amount: number;
      category: string;
    }) => {
      await mutateServer('/api/caixinha/expenses', 'POST', payload);
    },
    [mutateServer]
  );

  const updateExpense = useCallback(
    async (
      expenseId: string,
      patch: Partial<Pick<CaixinhaExpense, 'monthKey' | 'description' | 'amount' | 'category'>>
    ) => {
      await mutateServer(
        `/api/caixinha/expenses/${encodeURIComponent(expenseId)}`,
        'PUT',
        patch
      );
    },
    [mutateServer]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      await mutateServer(
        `/api/caixinha/expenses/${encodeURIComponent(expenseId)}`,
        'DELETE'
      );
    },
    [mutateServer]
  );

  const updateInitialBalance = useCallback(
    async (newBalance: number) => {
      await mutateServer('/api/caixinha/config', 'PUT', { initialBalance: newBalance });
    },
    [mutateServer]
  );

  const restoreSeed = useCallback(async () => {
    await mutateServer('/api/caixinha/restore-seed', 'POST');
  }, [mutateServer]);

  const signInGoogle = useCallback(async () => {
    if (!adminTokenRef.current) return;
    setActionError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Não foi possível entrar com o Google.'
      );
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setActionError(null);
    await signOut(auth);
    setHasCloudData(false);
  }, []);

  const syncCurrentToCloud = useCallback(async () => {
    if (!user || !adminTokenRef.current) return;
    setCloudSaving(true);
    setActionError(null);
    const uid = user.uid;
    const caixinhaId = config.id || DEFAULT_CAIXINHA_ID;

    try {
      const batch = writeBatch(db);
      const caixinhaRef = doc(db, 'caixinhas', caixinhaId);
      batch.set(caixinhaRef, {
        ownerId: uid,
        name: config.name.slice(0, 100),
        initialBalance: Number(config.initialBalance),
        startMonth: config.startMonth,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      members.forEach((m, index) => {
        const mRef = doc(db, `caixinhas/${caixinhaId}/members`, m.id);
        batch.set(mRef, {
          ownerId: uid,
          caixinhaId,
          name: (m.name || `Matrícula ${m.matricula}`).slice(0, 80),
          matricula: m.matricula.slice(0, 30),
          order: m.order || index + 1,
          status: m.status,
          entries: m.entries,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      Object.values(summaries).forEach((s) => {
        const sRef = doc(db, `caixinhas/${caixinhaId}/monthSummaries`, s.monthKey);
        const payload: Record<string, unknown> = {
          ownerId: uid,
          caixinhaId,
          monthKey: s.monthKey,
          extras: Number(s.extras),
          juros: Number(s.juros),
          notes: (s.notes || '').slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof s.previousBalanceOverride === 'number') {
          payload.previousBalanceOverride = s.previousBalanceOverride;
        }
        batch.set(sRef, payload);
      });

      expenses.forEach((e) => {
        const eRef = doc(db, `caixinhas/${caixinhaId}/expenses`, e.id);
        batch.set(eRef, {
          ownerId: uid,
          caixinhaId,
          monthKey: e.monthKey,
          description: e.description.slice(0, 140),
          amount: Number(e.amount),
          category: e.category.slice(0, 40),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      setHasCloudData(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `caixinhas/${caixinhaId}`);
    } finally {
      setCloudSaving(false);
    }
  }, [user, config, members, summaries, expenses]);

  return {
    isAdmin,
    authStatus,
    initialLoading,
    saving,
    user,
    hasCloudData,
    cloudSaving,
    isCloudMode,
    actionError,
    config,
    members,
    summaries,
    expenses,
    loginAdmin,
    setupAdminPassword,
    logoutAdmin,
    signInGoogle,
    signOutUser,
    syncCurrentToCloud,
    updateMemberCell,
    updateMemberStatus,
    upsertMember,
    deleteMember,
    updateMonthSummary,
    addExpense,
    updateExpense,
    deleteExpense,
    updateInitialBalance,
    restoreSeed,
  };
}
