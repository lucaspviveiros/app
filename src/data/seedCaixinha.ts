import type {
  CaixinhaConfig,
  CaixinhaExpense,
  CaixinhaMember,
  MemberEntry,
  MemberStatus,
  MonthSummary,
} from '../types/caixinha.ts';

export const DEFAULT_CAIXINHA_ID = 'caixinha-oeste-rj4';

const MONTHS_0_TO_15 = [
  '2025-09', // 0
  '2025-10', // 1
  '2025-11', // 2
  '2025-12', // 3
  '2026-01', // 4
  '2026-02', // 5
  '2026-03', // 6
  '2026-04', // 7
  '2026-05', // 8
  '2026-06', // 9
  '2026-07', // 10
  '2026-08', // 11
  '2026-09', // 12
  '2026-10', // 13
  '2026-11', // 14
  '2026-12', // 15
];

type RawCell = number | 'pg' | 'x' | 'xx' | 'inactive' | null;

function buildEntries(cells: Record<number, RawCell>): Record<string, MemberEntry> {
  const entries: Record<string, MemberEntry> = {};
  for (const [idxStr, raw] of Object.entries(cells)) {
    const monthKey = MONTHS_0_TO_15[Number(idxStr)];
    if (!monthKey || raw === null) continue;
    if (typeof raw === 'number') {
      entries[monthKey] = { kind: 'value', amount: raw };
    } else {
      entries[monthKey] = { kind: raw };
    }
  }
  return entries;
}

function rangeEntries(startIdx: number, endIdx: number, val: RawCell): Record<number, RawCell> {
  const obj: Record<number, RawCell> = {};
  for (let i = startIdx; i <= endIdx; i++) {
    obj[i] = val;
  }
  return obj;
}

export function createSeedData(ownerId = 'local-preview'): {
  config: CaixinhaConfig;
  members: CaixinhaMember[];
  summaries: Record<string, MonthSummary>;
  expenses: CaixinhaExpense[];
} {
  const config: CaixinhaConfig = {
    id: DEFAULT_CAIXINHA_ID,
    ownerId,
    name: 'Caixinha Oeste RJ4',
    initialBalance: 1907.7,
    startMonth: '2025-09',
  };

  const rawMembers: Array<{
    id: string;
    name: string;
    matricula: string;
    status: MemberStatus;
    cells: Record<number, RawCell>;
  }> = [
    {
      id: 'm_01_77',
      name: '77',
      matricula: '68110',
      status: 'active',
      cells: { 7: 75, 8: 75, 13: 75, 14: 75 },
    },
    {
      id: 'm_02_7meia',
      name: '7meia',
      matricula: '166820',
      status: 'dismissed',
      cells: rangeEntries(0, 15, 'inactive'),
    },
    {
      id: 'm_03_alencar',
      name: 'Alencar',
      matricula: '327581',
      status: 'active',
      cells: {
        0: 30, 1: 32, 2: 30, 3: 30, 4: 30, 5: 30, 6: 30, 7: 30,
        8: 30, 9: 30, 10: 30, 11: 30, 12: 30, 13: 45, 14: 35, 15: 55,
      },
    },
    {
      id: 'm_04_aquamen',
      name: 'Aquamen',
      matricula: '43907',
      status: 'active',
      cells: { 0: 1460, 1: 32, 2: 30, 3: 30, 4: 30, 6: 30, 9: 60, 11: 37, 15: 82.5 },
    },
    {
      id: 'm_05_biancovilli',
      name: 'Biancovilli',
      matricula: '19372',
      status: 'active',
      cells: {
        4: 360,
        ...rangeEntries(5, 10, 'pg'),
        11: 20,
        ...rangeEntries(12, 15, 'pg'),
      },
    },
    {
      id: 'm_06_canedo',
      name: 'Canêdo',
      matricula: '374393',
      status: 'not_contributed',
      cells: { 5: 100, 6: 30, 7: 30, 8: 30, 9: 30, 10: 30, 11: 50, 12: 30, 13: 35 },
    },
    {
      id: 'm_07_dias',
      name: 'Dias',
      matricula: '347469',
      status: 'dismissed',
      cells: rangeEntries(0, 15, 'inactive'),
    },
    {
      id: 'm_08_didi',
      name: 'Didi',
      matricula: '273430',
      status: 'active',
      cells: {
        0: 30, 1: 32, 2: 30, 4: 30, 5: 30, 6: 30, 7: 30,
        8: 30, 9: 30, 10: 215, 11: 30, 12: 30, 13: 35, 14: 35, 15: 35,
      },
    },
    {
      id: 'm_09_diego',
      name: 'Diego',
      matricula: '105562',
      status: 'dismissed',
      cells: {
        ...rangeEntries(0, 8, 30),
        ...rangeEntries(9, 15, 'inactive'),
      },
    },
    {
      id: 'm_10_felippe',
      name: 'Felippe',
      matricula: '295426',
      status: 'active',
      cells: {
        0: 120, 4: 30, 5: 30, 6: 30, 7: 30, 8: 30, 9: 30,
        10: 215, 11: 30, 12: 30, 13: 35, 14: 35, 15: 35,
      },
    },
    {
      id: 'm_11_garrute',
      name: 'Garrute',
      matricula: '355224',
      status: 'active',
      cells: { 4: 30, 6: 30, 10: 30, 12: 30, 14: 35, 15: 55 },
    },
    {
      id: 'm_12_james',
      name: 'James',
      matricula: '215031',
      status: 'dismissed',
      cells: {
        ...rangeEntries(0, 9, 'pg'),
        10: -140,
        ...rangeEntries(11, 15, 'inactive'),
      },
    },
    {
      id: 'm_13_janotti',
      name: 'Janotti',
      matricula: '135658',
      status: 'active',
      cells: {
        0: 30, 1: 32, 2: 30, 3: 30, 4: 30, 5: 30, 6: 30, 7: 30,
        8: 30, 9: 30, 10: 30, 11: 30, 12: 70, 13: 42, 14: 35, 15: 55,
      },
    },
    {
      id: 'm_14_daniel',
      name: 'Daniel',
      matricula: '420875',
      status: 'active',
      cells: {
        0: 'x',
        1: 'xx',
        ...rangeEntries(2, 8, 'x'),
        9: 30, 10: 30, 11: 50, 12: 30, 13: 45, 14: 35, 15: 35,
      },
    },
    {
      id: 'm_15_neto',
      name: 'Neto',
      matricula: '334480',
      status: 'active',
      cells: {
        1: 32, 2: 32, 3: 32, 4: 30, 5: 30, 6: 30, 7: 30,
        8: 30, 9: 30, 10: 30, 11: 30, 12: 30, 13: 35, 14: 35, 15: 35,
      },
    },
    {
      id: 'm_16_osvaldo',
      name: 'Osvaldo',
      matricula: '85413',
      status: 'dismissed',
      cells: rangeEntries(0, 15, 'inactive'),
    },
    {
      id: 'm_17_seara',
      name: 'Seara',
      matricula: '135666',
      status: 'not_contributed',
      cells: { 10: 50, 11: 30, 12: 30, 13: 200 },
    },
    {
      id: 'm_18_sid',
      name: 'Sid',
      matricula: '51349',
      status: 'active',
      cells: {
        ...rangeEntries(0, 12, 30),
        13: 35, 14: 35, 15: 55,
      },
    },
    {
      id: 'm_19_soares',
      name: 'Soares',
      matricula: '270180',
      status: 'not_contributed',
      cells: {
        0: 30, 1: 32, 2: 32,
        ...rangeEntries(3, 9, 30),
        10: 58, 11: 58,
      },
    },
    {
      id: 'm_20_taparica',
      name: 'Taparica',
      matricula: '292338',
      status: 'active',
      cells: {
        0: 50, 1: 50, 2: 50,
        ...rangeEntries(3, 9, 30),
        10: 215, 11: 50, 12: 30, 13: 35, 14: 35, 15: 95,
      },
    },
    {
      id: 'm_21_tiburcio',
      name: 'Tiburcio',
      matricula: '190233',
      status: 'active',
      cells: {
        2: 144,
        3: 'pg',
        4: 180,
        ...rangeEntries(5, 9, 'pg'),
        10: 185,
        11: 'pg',
        12: 120,
        ...rangeEntries(13, 15, 'pg'),
      },
    },
    {
      id: 'm_22_urso',
      name: 'Urso',
      matricula: '95230',
      status: 'dismissed',
      cells: {
        0: 30,
        ...rangeEntries(1, 15, 'inactive'),
      },
    },
    {
      id: 'm_23_valladao',
      name: 'Valladão',
      matricula: '115525',
      status: 'active',
      cells: {
        0: 30, 1: 30, 2: 30, 3: 'pg', 4: 'pg', 5: 90,
        ...rangeEntries(6, 12, 30),
        13: 150, 15: 80,
      },
    },
    {
      id: 'm_24_vilao',
      name: 'Vilão',
      matricula: '297941',
      status: 'active',
      cells: {
        1: 32, 2: 55.85, 3: 40,
        ...rangeEntries(4, 8, 30),
        11: 30, 13: 35, 15: 35,
      },
    },
    {
      id: 'm_25_viveiros',
      name: 'Viveiros',
      matricula: '298492',
      status: 'active',
      cells: {
        0: 30, 1: 32, 2: 30, 3: 30, 4: 30, 5: 30, 7: 30, 9: 30, 10: 425, 12: 30, 15: 75,
      },
    },
    {
      id: 'm_26_zizu',
      name: 'Zizu',
      matricula: '311340',
      status: 'not_contributed',
      cells: {
        1: 30,
        ...rangeEntries(2, 10, 'inactive'),
        11: 30, 12: 30, 13: 35,
      },
    },
    {
      id: 'm_27_amorim',
      name: 'Amorim',
      matricula: '427004',
      status: 'active',
      cells: {
        ...rangeEntries(0, 9, 'x'),
        10: 30, 11: 30, 12: 30, 13: 40, 14: 35, 15: 35,
      },
    },
    {
      id: 'm_28_tony',
      name: 'Tony',
      matricula: '256196',
      status: 'active',
      cells: {
        ...rangeEntries(0, 10, 'x'),
        11: 30, 12: 60, 13: 45, 14: 35, 15: 117.5,
      },
    },
    {
      id: 'm_29_rafael_silva',
      name: 'Rafael Silva',
      matricula: '319520',
      status: 'active',
      cells: {
        ...rangeEntries(0, 10, 'x'),
        11: 30, 12: 40, 13: 35, 14: 35, 15: 35,
      },
    },
    {
      id: 'm_30_mantena',
      name: 'Mantena',
      matricula: '',
      status: 'dismissed',
      cells: {
        13: 30,
        14: 'inactive',
        15: 'inactive',
      },
    },
    {
      id: 'm_31_jonas',
      name: 'Jonas',
      matricula: '',
      status: 'active',
      cells: { 13: 10, 15: 105 },
    },
    {
      id: 'm_32_zimmerman',
      name: 'Zimmerman',
      matricula: '',
      status: 'active',
      cells: {
        0: 30, 1: 30, 2: 30, 3: 30, 4: 30, 5: 60, 6: 'pg', 7: 30, 8: 'pg',
        9: 30, 10: 'pg', 11: 'pg', 12: 30, 13: 40, 14: 30, 15: 30,
      },
    },
    {
      id: 'm_33_saparuga',
      name: 'Saparuga',
      matricula: '467189',
      status: 'active',
      cells: { 14: 30, 15: 35 },
    },
  ];

  const members: CaixinhaMember[] = rawMembers.map((m, idx) => ({
    id: m.id,
    ownerId,
    caixinhaId: DEFAULT_CAIXINHA_ID,
    name: m.name,
    matricula: m.matricula,
    order: idx + 1,
    status: m.status,
    entries: buildEntries(m.cells),
  }));

  const extrasByIdx: Record<number, number> = {
    0: 60,
    1: 62,
    2: 30,
    3: 287,
    11: 60,
  };

  const jurosByIdx: Record<number, number> = {
    4: 59.95,
    5: 49.97,
    6: 63.68,
    7: 65.98,
    8: 73.09,
    9: 63.68,
    10: 42.3,
    11: 16.55,
    12: 18.27,
    13: 13.49,
    14: 27.14,
    15: 13.09,
  };

  // Historical balance checkpoints from the original spreadsheet PDF
  const previousOverrides: Record<number, number> = {
    3: 4793.07,
    4: 4030.57,
    5: 3998.63,
  };

  const summaries: Record<string, MonthSummary> = {};
  MONTHS_0_TO_15.forEach((monthKey, idx) => {
    summaries[monthKey] = {
      id: monthKey,
      ownerId,
      caixinhaId: DEFAULT_CAIXINHA_ID,
      monthKey,
      extras: extrasByIdx[idx] ?? 0,
      juros: jurosByIdx[idx] ?? 0,
      ...(previousOverrides[idx] !== undefined
        ? { previousBalanceOverride: previousOverrides[idx] }
        : {}),
      notes: '',
    };
  });

  const rawExpenses: Array<{ idx: number; amount: number; description: string; category: string }> = [
    { idx: 0, amount: 111.0, description: 'Despesa registrada na planilha (Set/25)', category: 'Geral' },
    { idx: 1, amount: 100.0, description: 'Despesa registrada na planilha (Out/25)', category: 'Geral' },
    { idx: 2, amount: 106.0, description: 'Despesa registrada na planilha (Nov/25)', category: 'Geral' },
    { idx: 3, amount: 1465.88, description: 'Despesa registrada na planilha (Dez/25)', category: 'Confraternização' },
    { idx: 4, amount: 838.8, description: 'Gasto 1 — Jan/26', category: 'Geral' },
    { idx: 4, amount: 3.09, description: 'Tarifa / Gasto 2 — Jan/26', category: 'Taxas' },
    { idx: 4, amount: 150.0, description: 'Gasto 3 — Jan/26', category: 'Geral' },
    { idx: 5, amount: 75.0, description: 'Gasto mensal fixo — Fev/26', category: 'Manutenção' },
    { idx: 5, amount: 42.5, description: 'Gasto 2 — Fev/26', category: 'Geral' },
    { idx: 5, amount: 0.03, description: 'Ajuste centavos / IOF — Fev/26', category: 'Taxas' },
    { idx: 6, amount: 75.0, description: 'Gasto mensal fixo — Mar/26', category: 'Manutenção' },
    { idx: 6, amount: 0.03, description: 'Ajuste centavos / IOF — Mar/26', category: 'Taxas' },
    { idx: 7, amount: 75.0, description: 'Gasto mensal fixo — Abr/26', category: 'Manutenção' },
    { idx: 8, amount: 170.44, description: 'Gasto registrado — Mai/26', category: 'Geral' },
    { idx: 9, amount: 470.77, description: 'Gasto 1 — Jun/26', category: 'Geral' },
    { idx: 9, amount: 74.12, description: 'Gasto 2 — Jun/26', category: 'Geral' },
    { idx: 9, amount: 337.5, description: 'Gasto 3 — Jun/26', category: 'Geral' },
    { idx: 10, amount: 3500.0, description: 'Retirada / Compra principal — Jul/26', category: 'Equipamentos / Eventos' },
    { idx: 10, amount: 960.0, description: 'Gasto 2 — Jul/26', category: 'Geral' },
    { idx: 10, amount: 36.25, description: 'Gasto 3 — Jul/26', category: 'Geral' },
    { idx: 10, amount: 1151.16, description: 'Gasto 4 — Jul/26', category: 'Geral' },
    { idx: 10, amount: 2.08, description: 'Tarifa / Ajuste — Jul/26', category: 'Taxas' },
    { idx: 10, amount: 60.5, description: 'Gasto 6 — Jul/26', category: 'Geral' },
    { idx: 11, amount: 362.24, description: 'Gasto 1 — Ago/26', category: 'Geral' },
    { idx: 11, amount: 68.0, description: 'Gasto 2 — Ago/26', category: 'Geral' },
    { idx: 12, amount: 200.0, description: 'Gasto 1 — Set/26', category: 'Geral' },
    { idx: 12, amount: 75.91, description: 'Gasto 2 — Set/26', category: 'Geral' },
    { idx: 12, amount: 152.4, description: 'Gasto 3 — Set/26', category: 'Geral' },
    { idx: 13, amount: 75.0, description: 'Gasto 1 — Out/26', category: 'Manutenção' },
    { idx: 13, amount: 100.0, description: 'Gasto 2 — Out/26', category: 'Geral' },
    { idx: 13, amount: 30.0, description: 'Gasto 3 — Out/26', category: 'Geral' },
    { idx: 13, amount: 450.0, description: 'Gasto 4 — Out/26', category: 'Geral' },
    { idx: 13, amount: 65.0, description: 'Gasto 5 — Out/26', category: 'Geral' },
    { idx: 14, amount: 75.0, description: 'Gasto 1 — Nov/26', category: 'Manutenção' },
    { idx: 14, amount: 194.0, description: 'Gasto 2 — Nov/26', category: 'Geral' },
    { idx: 14, amount: 60.0, description: 'Gasto 3 — Nov/26', category: 'Geral' },
    { idx: 15, amount: 1085.5, description: 'Gasto 1 — Dez/26', category: 'Confraternização' },
    { idx: 15, amount: 130.0, description: 'Gasto 2 — Dez/26', category: 'Geral' },
    { idx: 15, amount: 21.48, description: 'Gasto 3 — Dez/26', category: 'Geral' },
  ];

  const expenses: CaixinhaExpense[] = rawExpenses.map((e, idx) => ({
    id: `exp_${String(idx + 1).padStart(3, '0')}`,
    ownerId,
    caixinhaId: DEFAULT_CAIXINHA_ID,
    monthKey: MONTHS_0_TO_15[e.idx],
    description: e.description,
    amount: e.amount,
    category: e.category,
  }));

  return { config, members, summaries, expenses };
}
