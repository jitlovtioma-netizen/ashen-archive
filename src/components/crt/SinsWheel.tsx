"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { sfx } from "@/lib/audio";
import { optimizedSrc } from "@/lib/image";

interface SinsWheelProps {
  onClose: () => void;
}

type Sin = {
  id: string;
  name: string;
  /** цвет глаз черепа на картинке */
  color: string;
  /** центр круга в процентах от картинки */
  x: number;
  y: number;
  available: boolean;
  outcome: string;
  outcomeImage: string;
  outcomeGlyph: string;
};

const SINS: Sin[] = [
  {
    id: "pride",
    name: "ГОРДЫНЯ",
    color: "#b026ff",
    x: 50,
    y: 14.6,
    available: false,
    outcome: "",
    outcomeImage: "",
    outcomeGlyph: "🦁",
  },
  {
    id: "greed",
    name: "АЛЧНОСТЬ",
    color: "#f5d547",
    x: 77.9,
    y: 28,
    available: false,
    outcome: "",
    outcomeImage: "",
    outcomeGlyph: "💰",
  },
  {
    id: "lust",
    name: "ПОХОТЬ",
    color: "#ff4fa3",
    x: 84.8,
    y: 57.8,
    available: true,
    outcome:
      "Бруно отвернулся от всего, что когда-то определяло его суть — от магии, что текла по его жилам густее крови, от знаний, накопленных за шесть веков, от дружбы с Тургонвэ Аулендил Оромэар Таурингвэнтилем, чьё имя он больше не помнил. Всё это — пепел. Всё это — прах. Кали предложила ему нечто иное: вечный праздник плоти, утопию наслаждения, где каждый вздох — стон, каждое прикосновение — пожар, а каждое мгновенье растворяется в горячем, влажном забытьи.\n\nОн согласился — не от слабости, нет. От жадности. От того голода, что просыпается в мужчине, познавшем, что Кали может дать ему всё: власть над сном, власть над болью, власть над чужими телами и собственным разумом. Она шептала ему в уши, что мир — это пиршественный стол, а он — единственный достойный гость. И он поверил.\n\nЕго куклы — Чинчиро и Динамо — больше не сражаются. Они прислуживают: подносят вино, зажигают благовония, расстилают шёлковые покрывала. Его разум, когда-то способный управлять армиями, теперь пирует лишь образами: изгиб её спины, влажный блеск её глаз, вкус её губ, шёпот, от которого содрогается позвоночник. Кали — его богиня, его наложница, его тюрьма и его рай одновременно.\n\nОн позабыл своих друзей. Реми — друид, что когда-то делил с ним хлеб и дорогу — стал для него никем. Человек, которого он знал сотни лет, превратился в тень, в ничто, в пустое имя, не вызывающее ни тёплого воспоминания, ни укола совести. Все, кого он любил, все, кому клялся в верности — стёрты, выжжены, заменены единым образом: Кали. Её прикосновение, её голос, её дыхание на его коже. Бруно — величайший чародей Эларии — превратился в существо, живущее лишь плотью, лишь удовольствием, лишь этой бесконечной, ненасытной, всепоглощающей похотью, что сжигает его изнутри ярче любого пламени и слаще любого вина.\n\nА Кали улыбается. Она всегда улыбается. Она получила то, что хотела — не его разум, нет. Его желание. Его голод. Его вечную, трепещущую, беспомощную жажду её. И он отдаст ей всё — мир, душу, вечность — лишь бы она не переставала шептать его имя.",
    outcomeImage: "/heroes/sloth_outcome_lust.png",
    outcomeGlyph: "💋",
  },
  {
    id: "envy",
    name: "ЗАВИСТЬ",
    color: "#2ecc5b",
    x: 65.3,
    y: 81.8,
    available: false,
    outcome: "",
    outcomeImage: "",
    outcomeGlyph: "🐍",
  },
  {
    id: "gluttony",
    name: "ЧРЕВОУГОДИЕ",
    color: "#ffa630",
    x: 34.7,
    y: 81.8,
    available: false,
    outcome: "",
    outcomeImage: "",
    outcomeGlyph: "🍖",
  },
  {
    id: "wrath",
    name: "ГНЕВ",
    color: "#ff3b30",
    x: 15.3,
    y: 57.8,
    available: false,
    outcome: "",
    outcomeImage: "",
    outcomeGlyph: "🔥",
  },
  {
    id: "sloth",
    name: "УНЫНИЕ",
    color: "#4ab8ff",
    x: 22.4,
    y: 28,
    available: true,
    outcome:
      "Бруно после того как убил Амелию своими руками, впал в абсолютное уныние. То, что было когда-то разумом величайшего чародея Эларии, превратилось в серую, безмолвную пустоту. Он перестал стремиться хоть к чему-то — ни к магии, ни к свободе, ни к жизни. Его глаза остекленели, его руки безвольно лежали на коленях, а его разум, прежде способный управлять куклами с точностью хирурга, замер, как сломанные часы. Он был согласен на всё, что скажет ему Кали. Каждое её слово становилось для него законом, каждый её приказ — единственной нитью, связывающей его с реальностью. Она шептала ему, кого ненавидеть, кому доверять, что делать — и он слушал, не имея сил даже на сомнение. Его воля была раздавлена не магией, а собственным горем: тяжестью рук, что убили ту, что его разбудила. Кали ласково гладила его по голове и называла «послушным мальчиком». А он улыбался — пустой, мёртвой улыбкой человека, который больше не существует.",
    outcomeImage: "/heroes/sloth_outcome.png",
    outcomeGlyph: "💀",
  },
];

/** Диаметр нарисованного круга в процентах от ширины картинки. */
const CIRCLE_SIZE = 21.8;

/**
 * SinsWheel — колесо грехов Бруно («А что могло бы быть?» в его досье).
 * Зоны нажатия лежат ровно на нарисованных кругах и заданы в процентах,
 * поэтому совпадают с картинкой на экране любого размера.
 */
export function SinsWheel({ onClose }: SinsWheelProps) {
  const [selected, setSelected] = useState<Sin | null>(null);
  const [focused, setFocused] = useState<Sin | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      sfx.blip();
      if (selected) setSelected(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, onClose]);

  // исход длинный — открываем его с начала, а не с места прокрутки колеса
  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [selected]);

  if (typeof document === "undefined") return null;

  const open = (sin: Sin) => {
    if (!sin.available) {
      sfx.error();
      setFocused(sin);
      return;
    }
    sfx.whisper();
    setFocused(null);
    setSelected(sin);
  };

  return createPortal(
    <div
      ref={scrollRef}
      className="sins-overlay crt-scroll"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Колесо грехов"
    >
      <div
        className={`sins-window ${selected ? "sins-window-wide" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="text-center mb-4">
          <div className="text-[10px] text-dim tracking-widest mb-1">{"// ЧТО МОГЛО БЫ БЫТЬ? //"}</div>
          <h2 className="font-medieval text-2xl sm:text-3xl glow-amber tracking-wider">КОЛЕСО ГРЕХОВ</h2>
        </header>

        {!selected && (
          <>
            <div className="sins-wheel">
              <img src={optimizedSrc("/heroes/sins_wheel.png", 540)} alt="" draggable={false} />
              {SINS.map((sin) => (
                <button
                  key={sin.id}
                  onClick={() => open(sin)}
                  onMouseEnter={() => {
                    setFocused(sin);
                    sfx.hover();
                  }}
                  onMouseLeave={() => setFocused(null)}
                  onFocus={() => setFocused(sin)}
                  onBlur={() => setFocused(null)}
                  className="sins-spot"
                  data-available={sin.available}
                  aria-disabled={!sin.available}
                  aria-label={sin.available ? sin.name : `${sin.name} — исход ещё не открыт`}
                  style={
                    {
                      left: `${sin.x}%`,
                      top: `${sin.y}%`,
                      width: `${CIRCLE_SIZE}%`,
                      "--sin": sin.color,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
            <div className="sins-caption" aria-live="polite" style={{ color: focused?.color }}>
              {focused
                ? focused.available
                  ? `${focused.name} — увидеть исход`
                  : `${focused.name} — исход ещё не открыт`
                : "Выбери светящийся череп"}
            </div>
          </>
        )}

        {selected && (
          <article
            key={selected.id}
            className="sins-outcome panel clip-hud"
            style={{ "--sin": selected.color } as CSSProperties}
          >
            <figure className="sins-figure">
              <img src={optimizedSrc(selected.outcomeImage, 400)} alt={selected.name} />
            </figure>
            <div className="min-w-0">
              <div className="text-[10px] text-dim tracking-widest">{"// ИСХОД //"}</div>
              <h3 className="font-medieval text-2xl sins-title">
                {selected.outcomeGlyph} {selected.name}
              </h3>
              {selected.outcome.split("\n\n").map((p, i) => (
                <p key={i} className="sins-text">
                  {p}
                </p>
              ))}
            </div>
          </article>
        )}

        <footer className="flex justify-center gap-3 flex-wrap mt-5">
          {selected && (
            <button
              onClick={() => {
                setSelected(null);
                sfx.blip();
              }}
              className="btn-crt clip-hud-sm px-6 py-2 text-xs"
            >
              ◂ НАЗАД К КОЛЕСУ
            </button>
          )}
          <button onClick={onClose} className="btn-crt btn-red clip-hud-sm px-6 py-2 text-xs">
            ✕ ЗАКРЫТЬ
          </button>
        </footer>
      </div>

      <style>{`
        .sins-overlay {
          position: fixed; inset: 0; z-index: 9950; display: flex; padding: 16px;
          overflow-y: auto; background: rgba(0, 0, 0, 0.94);
        }
        /* margin: auto центрирует окно, но не обрезает верх, если оно выше экрана */
        .sins-window { margin: auto; width: min(100%, 560px, calc(100dvh - 240px)); min-width: min(100%, 300px); }
        .sins-window-wide { width: min(100%, 1040px); }
        .sins-wheel {
          position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden;
          border: 1px solid rgba(var(--amber-rgb), 0.3);
          box-shadow: 0 0 40px rgba(var(--amber-rgb), 0.15);
        }
        .sins-wheel img { width: 100%; height: 100%; display: block; }
        .sins-spot {
          position: absolute; aspect-ratio: 1; border-radius: 50%;
          transform: translate(-50%, -50%); cursor: not-allowed;
          background: rgba(10, 10, 10, 0.5); transition: background 0.25s, box-shadow 0.25s;
        }
        .sins-spot:hover, .sins-spot:focus-visible { background: rgba(10, 10, 10, 0.25); }
        .sins-spot[data-available="true"] {
          cursor: pointer; background: transparent;
          box-shadow: 0 0 0 2px var(--sin), 0 0 18px var(--sin);
          animation: sinsPulse 2.8s ease-in-out infinite;
        }
        .sins-spot[data-available="true"]:hover,
        .sins-spot[data-available="true"]:focus-visible {
          animation: none;
          background: color-mix(in srgb, var(--sin) 16%, transparent);
          box-shadow: 0 0 0 3px var(--sin), 0 0 34px var(--sin);
        }
        .sins-spot:focus-visible { outline: 2px solid #fff; outline-offset: 4px; }
        .sins-caption { margin-top: 12px; min-height: 1.6em; text-align: center; font-size: 15px; }
        .sins-outcome {
          display: grid; gap: 24px; padding: 20px; animation: sinsIn 0.4s ease-out backwards;
          border-color: color-mix(in srgb, var(--sin) 45%, transparent);
        }
        .sins-figure img { width: 100%; max-height: 46vh; object-fit: contain; border-radius: 8px; }
        .sins-title { color: var(--sin); margin: 2px 0 12px; }
        .sins-text { font-size: 16px; line-height: 1.65; margin-bottom: 0.9em; }
        @media (min-width: 768px) {
          .sins-outcome { grid-template-columns: minmax(220px, 34%) 1fr; padding: 28px; }
          .sins-figure { position: sticky; top: 16px; align-self: start; }
          .sins-figure img { max-height: 70vh; }
        }
        @keyframes sinsPulse { 50% { box-shadow: 0 0 0 2px var(--sin), 0 0 30px var(--sin); } }
        @keyframes sinsIn { from { opacity: 0; transform: translateY(10px); } }
      `}</style>
    </div>,
    document.body,
  );
}
