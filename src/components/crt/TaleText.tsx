"use client";

import { useEffect } from "react";
import { useWorld } from "@/lib/world";

// ─────────────────────────────────────────────────────────────────────────────
// «Переписчик» для Хроники Эларии (D&D): терминальные надписи интерфейса
// превращаются в книжные, пока открыт этот мир.
//   «// ПРОТОКОЛ_ДОСЬЕ //»  → «Страница хроники»
//   «▓▒░ Гила ░▒▓ — …»      → «Гила — …»
//   «ЗАКРЫТЬ ДОСЬЕ»          → «Закрыть досье»
// Исходный текст запоминается и возвращается при переходе в PF2e.
// Поля ввода не трогаем.
// ─────────────────────────────────────────────────────────────────────────────

const LABELS: Record<string, string> = {
  ПРОТОКОЛ_ДОСЬЕ: "Страница хроники",
  ОПИСАНИЕ: "Повествование",
  ОТНОШЕНИЯ: "Отношение к партии",
  ПРОЕКЦИЯ: "Иллюстрация",
  АРХИВНЫЙ_ИНДЕКС: "Оглавление",
};

// имена собственные, которые после понижения регистра нужно вернуть с большой
const PROPER = ["Элария", "Эларии", "Голарион", "Созидатель", "Созидателя", "Кали", "Бруно", "Реми", "Konami"];

const SKIP = "input, textarea, select, option, script, style, [contenteditable], .no-tale";

function sentence(s: string): string {
  let out = s.toLowerCase().replace(/(^|[.!?]\s+|^[^а-яёa-z]*)([а-яёa-z])/i, (_, a, b) => a + b.toUpperCase());
  for (const p of PROPER) out = out.replace(new RegExp(`(^|[^а-яё])${p.toLowerCase()}`, "g"), (_, a) => a + p);
  return out;
}

function label(raw: string): string {
  const key = raw.trim();
  if (LABELS[key]) return LABELS[key];
  if (!/[А-ЯЁA-Z]/.test(key) || /[а-яё]/.test(key)) return key.replace(/_/g, " ");
  return sentence(key.replace(/_/g, " "));
}

/** Книжная версия строки или null, если менять нечего. */
function rewrite(text: string): string | null {
  let t = text;
  // декоративные рамки вокруг имён
  t = t.replace(/▓▒░\s*/g, "").replace(/\s*░▒▓/g, "");
  // «// МЕТКА //» в любом месте строки и «// метка» в начале
  // (пробел после «//» значит, что дальше идёт текст — ставим разделитель)
  t = t.replace(/\/\/\s*([^/]+?)\s*\/\/(\s?)/g, (_, m, sp) => label(m) + (sp ? " · " : ""));
  t = t.replace(/^(\s*)\/\/\s*(.+)$/, (_, sp, m) => sp + label(m));
  // строки целиком в верхнем регистре (кнопки, плашки): «ЗАКРЫТЬ ДОСЬЕ» → «Закрыть досье»
  const letters = t.replace(/[^А-ЯЁа-яё]/g, "");
  if (letters.length >= 4 && letters === letters.toUpperCase() && !/\d[A-Z]|[A-Z]{2,}/.test(t)) {
    t = sentence(t);
  }
  return t === text ? null : t;
}

const originals = new Map<Text, string>();

function visit(node: Text) {
  const parent = node.parentElement;
  if (!parent || parent.closest(SKIP)) return;
  const cur = node.nodeValue ?? "";
  if (!cur.trim()) return;
  const next = rewrite(cur);
  if (next === null) return;
  if (!originals.has(node) || originals.get(node) !== cur) originals.set(node, cur);
  node.nodeValue = next;
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return visit(root as Text);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) visit(n as Text);
}

export function TaleText() {
  const world = useWorld();

  useEffect(() => {
    if (world !== "dnd") return;
    walk(document.body);
    const obs = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") visit(r.target as Text);
        else r.addedNodes.forEach(walk);
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => {
      obs.disconnect();
      // вернуть терминальные надписи (переход в PF2e или выход)
      for (const [node, text] of originals) if (node.isConnected) node.nodeValue = text;
      originals.clear();
    };
  }, [world]);

  return null;
}
