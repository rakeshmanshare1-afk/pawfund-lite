// js/state.js — CareRoute v3 Reactive Store (sessionStorage + pub/sub)

const STORAGE_KEY = 'careroute_v3_state';
const MAX_UNDO = 12;

export const DEMO_PETS = {
  kopi: {
    id: 'kopi',
    petName: 'Kopi',
    Type: 1,
    Age: 36,
    Breed1: 307,
    Breed2: 0,
    Gender: 2,
    Color1: 2,
    Color2: 0,
    Color3: 0,
    MaturitySize: 2,
    FurLength: 1,
    Vaccinated: 2,
    Dewormed: 2,
    Sterilized: 2,
    Health: 1,
    Quantity: 1,
    Fee: 0,
    State: 41326,
    VideoAmt: 0,
    PhotoAmt: 0,
    desc: 'Friendly older rescue looking for a calm home.',
    estimatedBreed: 'Kampung / Mixed Dog',
    photoQuality: null,
    photoDataUrl: '',
    photoHash: '',
    lastRisk: null,
    tierRm: 150,
    manualTier: false
  },
  milo: {
    id: 'milo',
    petName: 'Milo',
    Type: 2,
    Age: 12,
    Breed1: 266,
    Breed2: 0,
    Gender: 1,
    Color1: 1,
    Color2: 0,
    Color3: 0,
    MaturitySize: 2,
    FurLength: 1,
    Vaccinated: 1,
    Dewormed: 1,
    Sterilized: 1,
    Health: 1,
    Quantity: 1,
    Fee: 0,
    State: 41326,
    VideoAmt: 0,
    PhotoAmt: 2,
    desc: 'Calm indoor cat who enjoys sunny windows and gentle pats. Message us on WhatsApp to visit.',
    estimatedBreed: 'Domestic Shorthair Mix',
    photoQuality: null,
    photoDataUrl: '',
    photoHash: '',
    lastRisk: null,
    tierRm: 15,
    manualTier: false
  },
  oren: {
    id: 'oren',
    petName: 'Oren',
    Type: 1,
    Age: 2,
    Breed1: 307,
    Breed2: 0,
    Gender: 1,
    Color1: 4,
    Color2: 0,
    Color3: 0,
    MaturitySize: 2,
    FurLength: 1,
    Vaccinated: 1,
    Dewormed: 1,
    Sterilized: 2,
    Health: 1,
    Quantity: 1,
    Fee: 0,
    State: 41326,
    VideoAmt: 1,
    PhotoAmt: 6,
    desc: 'Playful healthy puppy raised with foster kids and socialized with pets. Dewormed and vaccinated with clinic card. WhatsApp 0123456789 to arrange a weekend meet-and-greet.',
    estimatedBreed: 'Local Puppy Mix',
    photoQuality: null,
    photoDataUrl: '',
    photoHash: '',
    lastRisk: null,
    tierRm: 15,
    manualTier: false
  }
};

function createDefaultState() {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  return {
    route: '#/home',
    lang: 'en',
    theme: prefersDark ? 'dark' : 'light',
    posterRatio: '3:4',
    wizardStep: 1,
    activePet: { ...DEMO_PETS.kopi },
    chatMessages: [],
    modelReady: false,
    modelError: '',
    treeCount: 0,
    threshold: 0.28,
    undoStack: []
  };
}

function loadInitialState() {
  const base = createDefaultState();
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      ...base,
      route: typeof parsed.route === 'string' ? parsed.route : base.route,
      lang: ['en', 'bm', 'zh'].includes(parsed.lang) ? parsed.lang : base.lang,
      theme: ['light', 'dark'].includes(parsed.theme) ? parsed.theme : base.theme,
      posterRatio: ['3:4', '9:16'].includes(parsed.posterRatio) ? parsed.posterRatio : base.posterRatio,
      wizardStep: [1, 2, 3].includes(Number(parsed.wizardStep)) ? Number(parsed.wizardStep) : 1,
      activePet: { ...base.activePet, ...(parsed.activePet || {}) },
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages.slice(-24) : []
    };
  } catch {
    return base;
  }
}

let state = loadInitialState();
const listeners = new Set();

function persist() {
  try {
    const safePet = { ...state.activePet };
    if (safePet.photoDataUrl && safePet.photoDataUrl.length > 260000) {
      safePet.photoDataUrl = '';
    }
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        route: state.route,
        lang: state.lang,
        theme: state.theme,
        posterRatio: state.posterRatio,
        wizardStep: state.wizardStep,
        activePet: safePet,
        chatMessages: state.chatMessages.slice(-16).map((m) => ({
          ...m,
          thumbUrl: m.thumbUrl && m.thumbUrl.length > 180000 ? '' : m.thumbUrl
        }))
      })
    );
  } catch {
    // Ignore sessionStorage quota errors on mobile browsers
  }
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(prev) {
  persist();
  for (const fn of listeners) {
    fn(state, prev);
  }
}

export function setState(patch, { recordUndo = false } = {}) {
  const prev = state;
  const undoStack = recordUndo
    ? [...state.undoStack.slice(-(MAX_UNDO - 1)), structuredClone(state.activePet)]
    : state.undoStack;

  state = { ...state, ...patch, undoStack };
  notify(prev);
}

export function updatePet(patch, { recordUndo = false } = {}) {
  const prev = state;
  const undoStack = recordUndo
    ? [...state.undoStack.slice(-(MAX_UNDO - 1)), structuredClone(state.activePet)]
    : state.undoStack;

  state = {
    ...state,
    activePet: { ...state.activePet, ...(patch || {}) },
    undoStack
  };
  notify(prev);
}

export function undoPetChange() {
  if (!state.undoStack.length) return false;
  const prev = state;
  const nextStack = [...state.undoStack];
  const restored = nextStack.pop();
  state = { ...state, activePet: restored, undoStack: nextStack };
  notify(prev);
  return true;
}

export function loadDemoPet(key) {
  const preset = DEMO_PETS[key] || DEMO_PETS.kopi;
  setState({
    activePet: { ...preset, lastRisk: null, manualTier: false },
    wizardStep: 1,
    undoStack: []
  });
}

export function appendChatMessage(msg) {
  const prev = state;
  state = {
    ...state,
    chatMessages: [...state.chatMessages.slice(-29), msg]
  };
  notify(prev);
}

export function clearChatMessages() {
  setState({ chatMessages: [] });
}
