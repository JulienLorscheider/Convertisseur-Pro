import { useEffect, useMemo, useRef, useState } from "react";
import { convertValue } from "./conversion";

type UnitDef = { id: string; label: string; unit: string; keywords?: string[] };
type Category = { id: string; label: string; units: UnitDef[] };

const CATEGORIES: Category[] = [
  {
    id: "length",
    label: "Longueur",
    units: [
      { id: "mm", label: "Millimètre (mm)", unit: "mm", keywords: ["mm, millimeter, millimeters, millimetre, millimetres"] },
      { id: "cm", label: "Centimètre (cm)", unit: "cm", keywords: ["cm, centimeter, centimeters, centimetre, centimetres"] },
      { id: "m", label: "Mètre (m)", unit: "m", keywords: ["m, meter, meters, metre, metres"] },
      { id: "km", label: "Kilomètre (km)", unit: "km", keywords: ["km, kilometer, kilometers, kilometre, kilometres"] },
      { id: "in", label: "Pouce (in)", unit: "inch", keywords: ["in", "inch", "inches", "pouce", "pouces"] },
      { id: "ft", label: "Pied (ft)", unit: "ft", keywords: ["ft", "foot", "feet", "pied", "pieds"] },
      { id: "yd", label: "Yard (yd)", unit: "yd", keywords: ["yd", "yard", "yards"] },
      { id: "mi", label: "Mile (mi)", unit: "mi", keywords: ["mi", "mile", "miles"] },
    ],
  },
  {
    id: "mass",
    label: "Masse",
    units: [
      { id: "mg", label: "Milligramme (mg)", unit: "mg", keywords: ["mg", "miligramme", "miligrammes"] },
      { id: "g", label: "Gramme (g)", unit: "g", keywords: ["g", "gramme", "grammes"] },
      { id: "kg", label: "Kilogramme (kg)", unit: "kg", keywords: ["kg", "kilogramme", "kilogrammes"] },
      { id: "t", label: "Tonne (t)", unit: "t", keywords: ["t", "tonne", "tonnes"] },
      { id: "oz", label: "Once (oz)", unit: "oz", keywords: ["oz"] },
      { id: "lb", label: "Livre (lb)", unit: "lb", keywords: ["livre", "pound"] },
    ],
  },
  {
    id: "temp",
    label: "Température",
    units: [
      { id: "c", label: "Celsius (°C)", unit: "degC", keywords: ["celsius", "celcius"] },
      { id: "f", label: "Fahrenheit (°F)", unit: "degF", keywords: ["fahrenheit"] },
      { id: "k", label: "Kelvin (K)", unit: "K", keywords: ["kelvin"] },
    ],
  },
  {
    id: "speed",
    label: "Vitesse",
    units: [
      { id: "kmh", label: "km/h", unit: "km/h", keywords: ["kmh", "kph", "km/h"] },
      { id: "mph", label: "m/h", unit: "m/h", keywords: ["mph, m/h"] },
      { id: "mps", label: "m/s", unit: "m/s", keywords: ["mps", "m/s"] },
      { id: "knot", label: "Noeud (kt)", unit: "knot", keywords: ["noeud", "noeuds", "kts"] },
    ],
  },
  {
    id: "data",
    label: "Données",
    units: [
      { id: "bit", label: "bit (b)", unit: "bit", keywords: ["bit"] },
      { id: "B", label: "octet (B)", unit: "B", keywords: ["byte", "bytes", "octet", "octets"] },
      { id: "kB", label: "kB", unit: "kB", keywords: ["kilobyte", "kilobytes", "kilo octet", "kilo octets"] },
      { id: "MB", label: "MB", unit: "MB", keywords: ["megabyte", "megabytes", "mega octet", "mega octets"] },
      { id: "GB", label: "GB", unit: "GB", keywords: ["gigabyte", "gigabytes", "giga octet", "giga octets"] },
      { id: "TB", label: "TB", unit: "TB", keywords: ["tonnebyte", "tonnebytes", "tonne octet", "tonne octets"] },
    ],
  },
];

type HistoryItem = {
  ts: number;
  categoryId: string;
  value: string;
  fromUnit: string;
  toUnit: string;
  resultText: string;
};

const LS_HISTORY = "convertisseur.history.v1";

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(LS_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]) {
  localStorage.setItem(LS_HISTORY, JSON.stringify(items.slice(0, 25)));
}

function norm(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function parseValueAndUnit(raw: string): { value: string; unitToken: string } | null {
  if (!raw) return null;

  const s = raw.trim();

  // 1) Séparer valeur numérique et unité brute
  // accepte: 1, 1.2, 12,5, -40, 1e3, 1.2e-3
  const match = s.match(
    /^([+-]?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)\s*(.+)$/i
  );

  if (!match) return null;

  const value = match[1];
  let unitRaw = match[2].trim();

  if (!unitRaw) return null;

  // 2) Normalisation forte de l’unité
  unitRaw = unitRaw.toLowerCase();

  // enlever espaces internes
  unitRaw = unitRaw.replace(/\s+/g, "");

  // symboles
  unitRaw = unitRaw.replace("µ", "u");

  // températures
  unitRaw = unitRaw.replace("°c", "degc");
  unitRaw = unitRaw.replace("°f", "degf");

  // vitesses (tolérance maximale)
  if (unitRaw === "kmh" || unitRaw === "kph") unitRaw = "km/h";
  if (unitRaw === "mph") unitRaw = "m/h";
  if (unitRaw === "mps") unitRaw = "m/s";

  return { value, unitToken: unitRaw };
}

type UnitHit = { categoryId: string; unit: string };

const DEFAULT_TO_BY_FROM: Record<string, string> = {
  // Longueur
  "mm": "cm",
  "cm": "m",
  "m": "cm",
  "km": "m",
  "inch": "cm",
  "ft": "m",
  "yd": "m",
  "mi": "km",

  // Masse
  "mg": "g",
  "g": "kg",
  "kg": "lb",
  "t": "kg",
  "oz": "g",
  "lb": "kg",

  // Température
  "degC": "degF",
  "degF": "degC",
  "K": "degC",

  // Vitesse
  "m/s": "km/h",
  "km/h": "m/h",
  "m/h": "km/h",
  "knot": "km/h",

  // Données
  "bit": "B",
  "B": "kB",
  "kB": "MB",
  "MB": "GB",
  "GB": "TB",
  "TB": "GB",
};

export default function App() {
  const [catId, setCatId] = useState(CATEGORIES[0].id);
  const cat = useMemo(() => CATEGORIES.find(c => c.id === catId)!, [catId]);

  const [value, setValue] = useState("1");
  const [fromUnit, setFromUnit] = useState(cat.units[0].unit);
  const [toUnit, setToUnit] = useState(cat.units[1]?.unit ?? cat.units[0].unit);

  const [filter, setFilter] = useState("");
  const filteredUnits = useMemo(() => {
    const f = norm(filter.trim());
    if (!f) return cat.units;
    return cat.units.filter(u => {
      const hay = [u.label, u.unit, ...(u.keywords ?? [])].map(norm).join(" ");
      return hay.includes(f);
    });
  }, [cat.units, filter]);

  const result = useMemo(() => convertValue(value, fromUnit, toUnit), [value, fromUnit, toUnit]);

  const [copied, setCopied] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  const unitIndex = useMemo(() => {
    const map = new Map<string, UnitHit>();

    for (const c of CATEGORIES) {
      for (const u of c.units) {
        const keys = new Set<string>();

        keys.add(norm(u.unit));
        keys.add(norm(u.label));
        (u.keywords ?? []).forEach(k => keys.add(norm(k)));

        // Petits bonus pour températures si l’utilisateur tape °c / °f
        if (u.unit === "degC") { keys.add("°c"); keys.add("degc"); keys.add("c"); }
        if (u.unit === "degF") { keys.add("°f"); keys.add("degf"); keys.add("f"); }

        for (const k of keys) {
          if (k) map.set(k, { categoryId: c.id, unit: u.unit });
        }
      }
    }
    return map;
  }, []);

  // Palette Cmd/Ctrl+K
  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteInputRef = useRef<HTMLInputElement | null>(null);

  const valueInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isK = e.key.toLowerCase() === "k";
      if ((e.metaKey || e.ctrlKey) && isK) {
        e.preventDefault();
        setPaletteOpen(true);
        setTimeout(() => paletteInputRef.current?.focus(), 0);
      }
      if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function onChangeCategory(newId: string) {
    setCatId(newId);
    const newCat = CATEGORIES.find(c => c.id === newId)!;

    const defaultFrom = newCat.units[0].unit;
    setFromUnit(defaultFrom);

    const defaultTo = newCat.units[1]?.unit ?? newCat.units[0].unit;
    setToUnit(defaultTo);

    setFilter("");

    // Vers intelligent si possible
    setSmartToFor(newId, defaultFrom);
  }

  function swap() {
    const a = fromUnit;
    setFromUnit(toUnit);
    setToUnit(a);
  }

  async function copyResult() {
    if (!result.ok) return;

    await navigator.clipboard.writeText(result.text);

    setCopied(true);
    setTimeout(() => setCopied(false), 900);

    // Desktop feel : on remet le focus et on sélectionne la valeur
    valueInputRef.current?.focus();
    valueInputRef.current?.select();
  }

  function setSmartToFor(categoryId: string, from: string) {
    const target = DEFAULT_TO_BY_FROM[from];
    if (!target) return;

    const category = CATEGORIES.find(c => c.id === categoryId);
    if (!category) return;

    const exists = category.units.some(u => u.unit === target);
    if (exists) setToUnit(target);
  }

  function commitSmartInputIfAny() {
    const parsed = parseValueAndUnit(value);
    if (!parsed) return;

    const key = norm(parsed.unitToken);
    const hit = unitIndex.get(key);
    if (!hit) return;

    // appliquer catégorie + unité source
    if (hit.categoryId !== catId) {
      const newCat = CATEGORIES.find(c => c.id === hit.categoryId)!;
      setCatId(hit.categoryId);
      setFromUnit(hit.unit);

      // to par défaut puis smart-to
      const fallbackTo = newCat.units[1]?.unit ?? newCat.units[0].unit;
      setToUnit(fallbackTo);
      setFilter("");
      setSmartToFor(hit.categoryId, hit.unit);
    } else {
      setFromUnit(hit.unit);
      setSmartToFor(catId, hit.unit);
    }

    // Nettoyer la valeur pour ne garder que le nombre
    setValue(parsed.value);
  }

  useEffect(() => {
    // Enregistre dans l'historique quand la conversion est valide
    if (!result.ok) return;
    const item: HistoryItem = {
      ts: Date.now(),
      categoryId: catId,
      value,
      fromUnit,
      toUnit,
      resultText: result.text,
    };
    const next = [item, ...history].filter((it, idx, arr) => {
      // évite doublons consécutifs
      if (idx === 0) return true;
      const prev = arr[idx - 1];
      return !(
        it.categoryId === prev.categoryId &&
        it.value === prev.value &&
        it.fromUnit === prev.fromUnit &&
        it.toUnit === prev.toUnit &&
        it.resultText === prev.resultText
      );
    });
    setHistory(next.slice(0, 12));
    saveHistory(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.ok, result.ok ? result.text : "", catId, value, fromUnit, toUnit]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !paletteOpen) {
        const active = document.activeElement;
        const isTyping =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          (active instanceof HTMLElement && active.isContentEditable);

        // Si l'utilisateur tape ailleurs que notre champ valeur, on évite de voler Enter
        if (isTyping && active !== valueInputRef.current) return;

        e.preventDefault();
        copyResult();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paletteOpen, result.ok, result.ok ? result.text : ""]);

  return (
    <div className="min-h-screen text-zinc-50">
      {/* Background */}
      <div className="fixed inset-0 -z-10 bg-zinc-950">
        <div className="absolute inset-0 bg-[radial-gradient(60%_60%_at_30%_20%,rgba(99,102,241,0.18),transparent_60%),radial-gradient(60%_60%_at_80%_30%,rgba(34,197,94,0.14),transparent_60%),radial-gradient(60%_60%_at_40%_90%,rgba(244,63,94,0.12),transparent_60%)]" />
        <div className="absolute inset-0 opacity-[0.06] [background-image:radial-gradient(rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:18px_18px]" />
      </div>

      <div className="mx-auto max-w-6xl p-6">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                ⚡
              </span>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Convertisseur
              </h1>
            </div>
            <p className="text-sm text-zinc-300/80">
              Tape <span className="font-medium text-zinc-200">“1 kg”</span> puis{" "}
              <span className="font-medium text-zinc-200">Entrée</span> → copie directe.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="group inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm hover:bg-white/10 active:scale-[0.99]"
              onClick={() => {
                setPaletteOpen(true);
                setTimeout(() => paletteInputRef.current?.focus(), 0);
              }}
              title="Cmd/Ctrl + K"
            >
              <span className="opacity-90">⌘</span>
              <span className="opacity-90">K</span>
              <span className="ml-1 text-zinc-200/90 group-hover:text-zinc-50">
                Palette
              </span>
            </button>

            <button
              onClick={copyResult}
              disabled={!result.ok}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-gradient-to-b from-white/10 to-white/5 px-4 py-2.5 text-sm hover:from-white/15 hover:to-white/10 disabled:opacity-40 active:scale-[0.99]"
            >
              {copied ? "✅ Copié" : "📋 Copier"}
            </button>
          </div>
        </header>

        {/* Layout */}
        <main className="mt-6 grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
          {/* Converter card */}
          <section className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-[0_20px_60px_-25px_rgba(0,0,0,0.6)] backdrop-blur-xl">
            {/* Category chips */}
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => {
                const active = c.id === catId;
                return (
                  <button
                    key={c.id}
                    onClick={() => onChangeCategory(c.id)}
                    className={[
                      "rounded-2xl px-3 py-2 text-sm ring-1 transition active:scale-[0.99]",
                      active
                        ? "bg-white/12 text-white ring-white/15"
                        : "bg-transparent text-zinc-300 ring-white/10 hover:bg-white/8 hover:text-zinc-100",
                    ].join(" ")}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            {/* Inputs */}
            <div className="mt-5 grid gap-4">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs uppercase tracking-wider text-zinc-300/80">
                      Valeur
                    </label>
                    <span className="text-xs text-zinc-400/80">
                      Entrée = détecte + copie
                    </span>
                  </div>

                  <div className="mt-2 rounded-3xl border border-white/10 bg-zinc-950/40 px-4 py-3 focus-within:border-white/20 focus-within:ring-2 focus-within:ring-white/10">
                    <input
                      ref={valueInputRef}
                      className="w-full bg-transparent text-lg outline-none placeholder:text-zinc-500"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitSmartInputIfAny();
                          setTimeout(() => copyResult(), 0);
                        }
                      }}
                      onBlur={() => commitSmartInputIfAny()}
                      inputMode="decimal"
                      placeholder='Ex : 12,5  |  1 kg  |  100 km/h  |  -40°C'
                    />
                  </div>
                </div>

                <button
                  onClick={swap}
                  className="mt-6 md:mt-0 md:self-end inline-flex items-center justify-center gap-2 rounded-3xl border border-white/10 bg-white/5 px-5 py-3 text-sm hover:bg-white/10 active:scale-[0.99]"
                  title="Inverser"
                >
                  ↔ Inverser
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs uppercase tracking-wider text-zinc-300/80">
                    De
                  </label>
                  <select
                    className="mt-2 w-full rounded-3xl border border-white/10 bg-zinc-950/40 px-4 py-3 text-sm outline-none hover:border-white/20"
                    value={fromUnit}
                    onChange={(e) => {
                      const u = e.target.value;
                      setFromUnit(u);
                      setSmartToFor(catId, u);
                    }}
                  >
                    {filteredUnits.map((u) => (
                      <option key={u.id} value={u.unit}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs uppercase tracking-wider text-zinc-300/80">
                    Vers
                  </label>
                  <select
                    className="mt-2 w-full rounded-3xl border border-white/10 bg-zinc-950/40 px-4 py-3 text-sm outline-none hover:border-white/20"
                    value={toUnit}
                    onChange={(e) => setToUnit(e.target.value)}
                  >
                    {filteredUnits.map((u) => (
                      <option key={u.id} value={u.unit}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs uppercase tracking-wider text-zinc-300/80">
                  Recherche d’unités
                </label>
                <div className="mt-2 rounded-3xl border border-white/10 bg-zinc-950/40 px-4 py-3 focus-within:border-white/20 focus-within:ring-2 focus-within:ring-white/10">
                  <input
                    className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-500"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Tape : pouce, km/h, kilo, degC…"
                  />
                </div>
              </div>

              {/* Result */}
              <div className="mt-1 rounded-3xl border border-white/10 bg-gradient-to-b from-white/10 to-white/5 p-5">
                {result.ok ? (
                  <div className="flex flex-col gap-1">
                    <div className="text-xs uppercase tracking-wider text-zinc-300/80">
                      Résultat
                    </div>
                    <div className="text-3xl sm:text-4xl font-semibold tracking-tight">
                      {result.text}
                    </div>
                    <div className="text-xs text-zinc-300/70">
                      Clique sur <span className="text-zinc-200">Copier</span> ou appuie sur{" "}
                      <span className="text-zinc-200">Entrée</span>.
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-rose-200">{result.error}</div>
                )}
              </div>
            </div>
          </section>

          {/* History card */}
          <aside className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Historique</h2>
              <button
                className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-xs hover:bg-white/10"
                onClick={() => {
                  setHistory([]);
                  saveHistory([]);
                }}
              >
                Effacer
              </button>
            </div>

            <div className="mt-4 grid gap-2">
              {history.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-zinc-950/30 p-3 text-sm text-zinc-400">
                  Aucun historique pour le moment.
                </div>
              ) : (
                history.map((h) => (
                  <button
                    key={h.ts}
                    className="w-full text-left rounded-2xl border border-white/10 bg-zinc-950/30 p-3 hover:bg-zinc-950/50 active:scale-[0.99]"
                    onClick={() => {
                      onChangeCategory(h.categoryId);
                      setValue(h.value);
                      setFromUnit(h.fromUnit);
                      setToUnit(h.toUnit);
                    }}
                  >
                    <div className="text-xs text-zinc-400">
                      {new Date(h.ts).toLocaleString()}
                    </div>
                    <div className="mt-1 text-sm text-zinc-100">
                      {h.value} {h.fromUnit} →{" "}
                      <span className="font-semibold">{h.resultText}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="mt-4 text-xs text-zinc-400/80">
              Astuce : clique un élément pour le recharger.
            </div>
          </aside>
        </main>

        {/* Palette modal */}
        {paletteOpen && (
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onMouseDown={() => setPaletteOpen(false)}
          >
            <div
              className="w-full max-w-xl rounded-3xl border border-white/10 bg-zinc-950/80 p-4 shadow-2xl"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="text-xs text-zinc-300/80">
                Palette — tape une catégorie ou une unité
              </div>
              <input
                ref={paletteInputRef}
                className="mt-3 w-full rounded-3xl border border-white/10 bg-zinc-900/60 px-4 py-3 text-sm outline-none placeholder:text-zinc-500 focus:border-white/20 focus:ring-2 focus:ring-white/10"
                placeholder="Ex : longueur, km/h, pouce, kilo…"
                onChange={(e) => {
                  const q = norm(e.target.value);
                  const foundCat = CATEGORIES.find((c) => norm(c.label).includes(q));
                  if (foundCat) onChangeCategory(foundCat.id);
                  setFilter(e.target.value);
                }}
              />
              <div className="mt-3 text-xs text-zinc-400">
                Échap pour fermer.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}