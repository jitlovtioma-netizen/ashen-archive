"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChapterIntro } from "./ChapterIntro";
import { createPortal } from "react-dom";
import { useArchive } from "@/lib/store";
import { usePresence, kickUser, presenceEnabled, presenceBackend } from "@/lib/presence";
import { sfx } from "@/lib/audio";
import type { Achievement, Character, GameSystem, PresenceUser, UserSummary } from "@/lib/types";
import { Sigil } from "@/components/crt/Sigil";
import { UserProfileModal } from "@/components/crt/UserProfileModal";
import { RecordModal } from "@/components/crt/RecordModal";
import type { CardRecord } from "@/components/crt/RecordCard";
import { secretsShardsRequired } from "@/lib/types";
import { SYS_COLOR, SYS_LABEL, SORT_MODES, SortMode, daysInArchive, formatDateRu, formatLastSeen, formatDuration, Stat } from "./profile/shared";
import { AdminPanel } from "./profile/AdminPanel";
import { optimizedSrc } from "@/lib/image";

export function ProfileSection({ system }: { system: GameSystem }) {
  const user = useArchive((s) => s.user);
  const shards = useArchive((s) => s.shards);
  const achievements = useArchive((s) => s.achievements);
  const unlockedIds = useArchive((s) => s.unlockedIds);
  const solvedRiddles = useArchive((s) => s.solvedRiddles);
  const revealedSecrets = useArchive((s) => s.revealedSecrets);
  const konamiUnlocked = useArchive((s) => s.konamiUnlocked);
  const gaze = useArchive((s) => s.gaze);
  const totalShardWords = useArchive((s) => s.totalShardWords);
  // v5.5 — коллекция ириса: сколько досье с ⟪…⟫ прочитано
  const irisReadIds = useArchive((s) => s.irisReadIds);
  const pushToast = useArchive((s) => s.pushToast);
  const resetMyProgress = useArchive((s) => s.resetMyProgress);

  const online = usePresence((s) => s.online);
  const lastSeenMap = usePresence((s) => s.lastSeen);

  const [users, setUsers] = useState<UserSummary[] | null>(null);
  const [achCatalog, setAchCatalog] = useState<Achievement[] | null>(null);
  const [characters, setCharacters] = useState<Character[] | null>(null);
  const [viewUser, setViewUser] = useState<UserSummary | null>(null);
  // v5.5 — реестр ирис-досье текущего мира (для счётчика коллекции)
  const [irisTotal, setIrisTotal] = useState<number | null>(null);
  // досье своего персонажа, открытое прямо из профиля (с правом редактирования)
  const [myDossierOpen, setMyDossierOpen] = useState(false);
  // v5.7.2 — стабильный колбэк закрытия досье (фикс «архив завис»)
  const closeMyDossier = useCallback(() => setMyDossierOpen(false), [setMyDossierOpen]);
  // ревизия данных: после правки досье перечитываем каталог персонажей
  const dataRevision = useArchive((s) => s.dataRevision);

  // ── фильтр стражей по миру ──
  const [worldFilter, setWorldFilter] = useState<"ALL" | GameSystem>("ALL");

  // ── сортировка стражей: сеть / прогресс / стаж ──
  const [sortMode, setSortMode] = useState<SortMode>("ONLINE");

  // ── какие достижения показать ──
  const [achFilter, setAchFilter] = useState<"ALL" | "OPEN" | "LOCKED">("ALL");

  // ── тикер, чтобы относительные времена («был в сети N мин») обновлялись ──
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // ── сброс прогресса: двухшаговое подтверждение ──
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isAdmin = user?.role === "ADMIN";

  useEffect(() => {
    fetch("/api/users")
      .then((r) => r.json())
      .then((d) => setUsers(d.users ?? []))
      .catch(() => {});
    fetch("/api/achievements")
      .then((r) => r.json())
      .then((d) => setAchCatalog(d ?? []))
      .catch(() => {});
  }, []);

  // v5.5 — сколько в мире досье с полным искажением (⟪…⟫);
  // обновляем при изменении данных архива (Мастерская могла добавить ирис)
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/archive?type=iris&system=${system}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { total?: number } | null) => {
        if (cancelled || !d || typeof d.total !== "number") return;
        setIrisTotal(d.total);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [system, dataRevision]);

  // каталог персонажей ОБЕИХ миров — своя привязка, имена персонажей
  // в карточках стражей и админ-привязки (перечитывается после правок досье)
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/archive?type=characters&system=DND")
        .then((r) => r.json())
        .catch(() => []),
      fetch("/api/archive?type=characters&system=PF2E")
        .then((r) => r.json())
        .catch(() => []),
    ]).then(([a, b]) => {
      if (cancelled) return;
      setCharacters([
        ...(Array.isArray(a) ? a : []),
        ...(Array.isArray(b) ? b : []),
      ]);
    });
    return () => {
      cancelled = true;
    };
  }, [dataRevision]);

  const achList = useMemo(
    () => (achCatalog ?? []).filter((a) => !a.system || a.system === system),
    [achCatalog, system],
  );

  const onlineByLogin = useMemo(() => {
    const m = new Map<string, PresenceUser>();
    for (const o of online) m.set(o.login, o);
    return m;
  }, [online]);

  // мой персонаж (если привязан)
  const myCharacter = useMemo(
    () => characters?.find((c) => c.id === user?.characterId) ?? null,
    [characters, user?.characterId],
  );

  // карточка досье моего персонажа — для модалки из профиля
  const myCharacterCard: CardRecord | null = useMemo(
    () =>
      myCharacter
        ? {
            id: myCharacter.id,
            name: myCharacter.name,
            subtitle: `${myCharacter.category} · ${myCharacter.race} · ${myCharacter.title}`,
            system: myCharacter.system,
            description: myCharacter.description,
            sigil: myCharacter.sigil,
            isLocked: myCharacter.isLocked,
            isCorrupted: myCharacter.isCorrupted,
            secretFragment: myCharacter.secretFragment,
            shardWord: myCharacter.shardWord,
            mapX: myCharacter.mapX,
            mapY: myCharacter.mapY,
            imageUrl: myCharacter.imageUrl,
            status: myCharacter.status as "ALIVE" | "DEAD" | "MISSING",
            recordType: "character",
            characterTitle: myCharacter.title,
            characterCategory: myCharacter.category,
            characterRace: myCharacter.race,
          }
        : null,
    [myCharacter],
  );

  // собственная карточка в реестре — оттуда берём дату вступления в архив
  const myCreatedAt = useMemo(
    () => users?.find((u) => u.login === user?.login)?.createdAt ?? null,
    [users, user?.login],
  );
  const myDays = myCreatedAt ? daysInArchive(myCreatedAt) : 0;
  const mySinceDate = myCreatedAt ? formatDateRu(myCreatedAt) : null;

  // id → персонаж (для имён в карточках стражей)
  const charById = useMemo(() => {
    const m = new Map<string, Character>();
    for (const c of characters ?? []) m.set(c.id, c);
    return m;
  }, [characters]);

  // балл прогресса стража (для сортировки «по прогрессу»):
  // достижения и осколки памяти весят больше прочих находок
  const progressScore = (u: UserSummary): number => {
    const s = u.summary;
    if (!s) return -1;
    return (
      s.achievements * 3 +
      s.shards * 2 +
      s.unlockedIds +
      s.solvedRiddles +
      s.revealedSecrets
    );
  };

  // сортировка стражей — зависит от выбранного режима (+ фильтр по миру)
  const sortedUsers = useMemo(() => {
    if (!users) return null;
    const list = [...users].filter(
      (u) => worldFilter === "ALL" || u.system === worldFilter,
    );
    if (sortMode === "PROGRESS") {
      list.sort(
        (a, b) => progressScore(b) - progressScore(a) || a.login.localeCompare(b.login),
      );
    } else if (sortMode === "DAYS") {
      list.sort(
        (a, b) =>
          daysInArchive(b.createdAt) - daysInArchive(a.createdAt) ||
          a.login.localeCompare(b.login),
      );
    } else {
      // ПО СЕТИ: онлайн первыми, затем админы, далее по логину
      list.sort((a, b) => {
        const aOn = onlineByLogin.has(a.login) ? 0 : 1;
        const bOn = onlineByLogin.has(b.login) ? 0 : 1;
        if (aOn !== bOn) return aOn - bOn;
        const aAdm = a.role === "ADMIN" ? 0 : 1;
        const bAdm = b.role === "ADMIN" ? 0 : 1;
        if (aAdm !== bAdm) return aAdm - bAdm;
        return a.login.localeCompare(b.login);
      });
    }
    return list;
  }, [users, onlineByLogin, worldFilter, sortMode]);

  // сброс прогресса до нуля (сервер + локальный стор)
  const doReset = async () => {
    setResetting(true);
    const ok = await resetMyProgress();
    setResetting(false);
    setConfirmReset(false);
    if (confirmTimer.current) {
      clearTimeout(confirmTimer.current);
      confirmTimer.current = null;
    }
    if (ok) {
      sfx.glitch();
      pushToast({
        kind: "warn",
        title: "ПРОГРЕСС ОБНУЛЁН",
        body: "Архив забыл ваши шаги. Прогресс этого мира сброшен до нуля.",
      });
    } else {
      sfx.error();
      pushToast({
        kind: "warn",
        title: "ОТКАЗ АРХИВА",
        body: "Сброс не выполнен — связь с хранилищем прервана.",
      });
    }
  };

  const armReset = () => {
    setConfirmReset(true);
    sfx.thud();
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    confirmTimer.current = setTimeout(() => setConfirmReset(false), 6000);
  };

  useEffect(() => {
    return () => {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    };
  }, []);

  const gazeColor =
    gaze >= 90 ? "var(--red)" : gaze >= 60 ? "var(--amber)" : "var(--green)";

  // общий путь стража: доля собранного в этом мире (осколки, достижения, ирис)
  const shardsReq = secretsShardsRequired(system);
  const pathParts = [
    Math.min(shards.length, shardsReq) / shardsReq,
    achList.length ? achievements.filter((c) => achList.some((a) => a.code === c)).length / achList.length : 0,
    ...(irisTotal ? [Math.min(irisReadIds.length, irisTotal) / irisTotal] : []),
  ];
  const pathPct = Math.round((pathParts.reduce((s, x) => s + x, 0) / pathParts.length) * 100);
  const achOpened = achList.filter((a) => achievements.includes(a.code)).length;
  // открытые — первыми
  const achShown = achList
    .filter((a) =>
      achFilter === "ALL" ? true : achFilter === "OPEN" ? achievements.includes(a.code) : !achievements.includes(a.code),
    )
    .sort((a, b) => Number(achievements.includes(b.code)) - Number(achievements.includes(a.code)));

  return (
    <section className="profile flex flex-col gap-4">
      {/* ─── шапка раздела ─── */}
      <ChapterIntro code="ЗАПРОС_ПРОФИЛЬ_СТРАЖА" />
      <div className="crt-only panel clip-hud-sm px-3 py-2 flex items-center gap-2 flex-wrap">
        <span className="text-[10px] text-dim tracking-widest">
          КОРЕНЬ &gt; СЕКТОР_{system} &gt;
        </span>
        <span className="text-[11px] glow-amber tracking-widest">
          ЗАПРОС_ПРОФИЛЬ_СТРАЖА
        </span>
        <span className="flex-1" />
        {presenceEnabled && (
          <span className="chip chip-ok text-[10px]">
            <span className="online-dot inline-block mr-1 align-middle" />
            В СЕТИ: {online.length}
          </span>
        )}
      </div>

      {/* ─── кто я ─── */}
      <div className="profile-hero panel clip-hud brackets">
        <div className={`profile-portrait ${isAdmin ? "is-admin" : ""}`}>
          {myCharacter?.imageUrl ? (
            <img src={optimizedSrc(myCharacter.imageUrl, 160)} alt={myCharacter.name} />
          ) : (
            <Sigil glyph={isAdmin ? "⚡" : "🛡"} size={96} spin={isAdmin} corrupted={false} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="profile-kicker">{isAdmin ? "Созидатель архива" : "Страж архива"}</div>
          <h2 className="profile-name font-medieval">{user?.displayName ?? "—"}</h2>
          <div className="profile-meta">
            <span>
              логин <b>{user?.login}</b>
            </span>
            <span style={{ color: SYS_COLOR[system] }}>{SYS_LABEL[system]}</span>
            {mySinceDate && (
              <span title={`В архиве с ${mySinceDate}`}>
                {myDays} дн. в архиве
              </span>
            )}
            <span className="profile-online">
              <span className="online-dot" /> в сети
            </span>
          </div>
          <div className="profile-path" title="Осколки памяти, достижения и прочитанный ирис этого мира">
            <div className="profile-path-head">
              <span>Путь стража</span>
              <b>{pathPct}%</b>
            </div>
            <div className="profile-bar">
              <span style={{ width: `${pathPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* ─── находки ─── */}
      <div className="profile-stats stagger-children">
        <Stat label="Осколки памяти" value={`${Math.min(shards.length, shardsReq)}/${shardsReq}`} color="green" />
        <Stat label="Достижения" value={`${achOpened}/${achList.length || "…"}`} color="amber" />
        <Stat label="Снятые печати" value={`${unlockedIds.length}`} color="green" />
        <Stat label="Разгаданные загадки" value={`${solvedRiddles.length}`} color="violet" />
        <Stat label="Раскрытые секреты" value={`${revealedSecrets.length}`} color="violet" />
        {irisTotal !== null && irisTotal > 0 && (
          <Stat
            label="Ирис прочитан"
            value={`${Math.min(irisReadIds.length, irisTotal)}/${irisTotal}`}
            color="violet"
            bar={{ pct: Math.min(100, Math.round((irisReadIds.length / irisTotal) * 100)), kind: "iris" }}
          />
        )}
        <Stat label="Взгляд Созидателя" value={`${Math.round(gaze)}%`} color="green" valueColor={gazeColor} />
        {konamiUnlocked && <Stat label="Konami-секрет" value="⟁" color="violet" />}
      </div>

      {/* ─── мой герой ─── */}
      <div className="panel clip-hud-sm p-4">
        <div className="profile-section-title">Мой герой</div>
        {myCharacter ? (
          <div className="profile-hero-card">
            {myCharacter.imageUrl && (
              <img src={optimizedSrc(myCharacter.imageUrl, 110)} alt={myCharacter.name} className="profile-hero-art" />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-medieval text-xl glow-amber">
                {myCharacter.sigil} {myCharacter.name}
              </div>
              <div className="text-sm text-dim">
                {myCharacter.title} · {myCharacter.race}
              </div>
              <div
                className="text-xs mt-1"
                style={{
                  color:
                    myCharacter.status === "DEAD"
                      ? "var(--red)"
                      : myCharacter.status === "MISSING"
                        ? "var(--amber)"
                        : "var(--green)",
                }}
              >
                {myCharacter.status === "DEAD" ? "💀 Пал" : myCharacter.status === "MISSING" ? "❓ Пропал без вести" : "✓ Жив"}
              </div>
              <div className="text-xs text-dim italic mt-1">Это ваше досье: в него можно вписывать свою историю.</div>
            </div>
            <button
              onClick={() => {
                sfx.select();
                setMyDossierOpen(true);
              }}
              onMouseEnter={() => sfx.hover()}
              className="btn-crt btn-amber clip-hud-sm px-4 py-2 text-xs shrink-0"
            >
              ✎ Открыть досье
            </button>
          </div>
        ) : (
          <div className="text-sm text-dim italic">
            Герой ещё не привязан к вашему стражу — попросите Созидателя.
          </div>
        )}
      </div>

      {/* ─── достижения ─── */}
      <div className="panel clip-hud-sm p-4">
        <div className="flex items-center gap-3 flex-wrap mb-2">
          <div className="profile-section-title mb-0">Достижения</div>
          <span className="text-sm text-dim">
            {achOpened} из {achList.length || "…"}
          </span>
          <span className="flex-1" />
          <div className="profile-tabs" role="tablist" aria-label="Какие достижения показать">
            {(
              [
                ["ALL", "Все"],
                ["OPEN", "Открытые"],
                ["LOCKED", "Сокрытые"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={achFilter === id}
                data-active={achFilter === id}
                onClick={() => {
                  setAchFilter(id);
                  sfx.hover();
                }}
                className="btn-crt clip-hud-sm px-3 py-1 text-[11px]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="profile-bar mb-4">
          <span style={{ width: `${achList.length ? Math.round((achOpened / achList.length) * 100) : 0}%` }} />
        </div>
        <div className="profile-ach-grid">
          {achShown.map((a) => {
            const on = achievements.includes(a.code);
            return (
              <div key={a.id} className={`profile-ach panel-inset ${on ? "is-open" : "is-locked"}`}>
                <Sigil glyph={on ? a.sigil : "🔒"} size={40} spin={on} corrupted={false} />
                <div className="flex-1 min-w-0">
                  <div className={`font-medieval text-[15px] leading-tight ${on ? "glow-amber" : "text-dim"}`}>
                    {on ? a.name : "Сокрытое достижение"}
                  </div>
                  <p className="text-xs text-dim mt-1 leading-relaxed">
                    {on ? a.description : "Откроется, когда вы его заслужите."}
                  </p>
                  {!on && a.code === "DESTROYER" && (
                    <div className="profile-note" style={{ borderColor: "var(--cyan)" }}>
                      <b className="glow-cyan">Намёк:</b> вспомни прошлое
                    </div>
                  )}
                  {on && a.secretFragment && (
                    <div className="profile-note" style={{ borderColor: "var(--violet)" }}>
                      <b className="glow-violet">Подсказка:</b> {a.secretFragment}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {achList.length > 0 && achShown.length === 0 && (
            <div className="text-sm text-dim italic">
              {achFilter === "OPEN" ? "Пока ни одного — архив ждёт ваших шагов." : "Все достижения открыты!"}
            </div>
          )}
        </div>
      </div>

      {/* ─── стражи архива (все + онлайн) ─── */}
      <div className="panel clip-hud-sm p-3">
        <div className="flex items-center gap-2 flex-wrap mb-3">
          <div className="profile-section-title mb-0">Стражи архива</div>
          <span className="flex-1" />
          {presenceEnabled ? (
            <span className="chip chip-ok text-[10px]">
              В СЕТИ: {online.length}
            </span>
          ) : (
            <span className="chip text-[10px] text-dim">
              ◌ БЕЗ ЗЕРКАЛА
            </span>
          )}
          <span className="chip text-[10px]">ВСЕГО: {users?.length ?? "···"}</span>
        </div>

        <div className="flex items-center gap-3 flex-wrap mb-3 text-[10px] text-dim tracking-wider">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5" style={{ background: "var(--red)" }} />
            ЭЛАРИЯ (D&D)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5" style={{ background: "var(--cyan)" }} />
            ГОЛАРИОН (PF2E)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5" style={{ background: "var(--amber)" }} />
            АДМИНИСТРАТОР
          </span>
          <span className="flex-1" />
          {/* фильтр по миру */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[9px] text-dim tracking-widest">ФИЛЬТР:</span>
            {(["ALL", "DND", "PF2E"] as const).map((f) => {
              const active = worldFilter === f;
              const color =
                f === "DND" ? "var(--red)" : f === "PF2E" ? "var(--cyan)" : "var(--amber)";
              return (
                <button
                  key={f}
                  onClick={() => {
                    setWorldFilter(f);
                    sfx.hover();
                  }}
                  className={`chip text-[9px] cursor-pointer transition-all ${
                    active ? "" : "opacity-45 hover:opacity-80"
                  }`}
                  style={
                    active
                      ? {
                          color,
                          borderColor: color,
                          boxShadow: `0 0 10px ${color}33`,
                        }
                      : undefined
                  }
                  aria-pressed={active}
                >
                  {f === "ALL" ? "ВСЕ" : f === "DND" ? "ЭЛАРИЯ" : "ГОЛАРИОН"}
                </button>
              );
            })}
          </div>
          {/* сортировка реестра стражей */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[9px] text-dim tracking-widest">СОРТ:</span>
            {SORT_MODES.map((m) => {
              const active = sortMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setSortMode(m.id);
                    sfx.hover();
                  }}
                  className={`chip text-[9px] cursor-pointer transition-all ${
                    active ? "" : "opacity-45 hover:opacity-80"
                  }`}
                  style={
                    active
                      ? {
                          color: "var(--green)",
                          borderColor: "var(--green)",
                          boxShadow: "0 0 10px rgba(120,255,170,0.18)",
                        }
                      : undefined
                  }
                  aria-pressed={active}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {!users && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="panel-inset p-3 h-20 animate-pulse" />
            ))}
          </div>
        )}

        {sortedUsers && (
          <div className="profile-guards">
            {sortedUsers.map((u) => {
              const pres = onlineByLogin.get(u.login);
              const isOnline = !!pres;
              const isSelf = u.login === user?.login;
              const color = SYS_COLOR[u.system];
              const char = u.characterId
                ? charById.get(u.characterId)
                : undefined;
              const openDossier = isAdmin && !isSelf;
              return (
                <div
                  key={u.login}
                  onClick={openDossier ? () => setViewUser(u) : undefined}
                  onKeyDown={
                    openDossier
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setViewUser(u);
                          }
                        }
                      : undefined
                  }
                  role={openDossier ? "button" : undefined}
                  tabIndex={openDossier ? 0 : undefined}
                  className={`guard-card panel clip-hud-sm p-3 border-l-2 ${isOnline ? "guard-online" : ""} ${u.role === "ADMIN" ? "guard-admin" : ""} ${isSelf ? "guard-self" : ""} ${openDossier ? "cursor-pointer hover:brightness-125 transition-[filter]" : ""}`}
                  style={{ borderLeftColor: color }}
                  title={
                    isSelf
                      ? "Это вы"
                      : openDossier
                        ? "Открыть полное досье стража"
                        : undefined
                  }
                >
                  <div className="flex items-center gap-2">
                    <span className={isOnline ? "online-dot shrink-0" : "offline-dot shrink-0"} />
                    <span className="text-xs truncate flex-1 min-w-0">
                      {u.role === "ADMIN" && <span className="glow-amber">⚡ </span>}
                      {u.displayName}
                    </span>
                    {isSelf && (
                      <span className="chip chip-ok text-[9px] shrink-0">ЭТО ВЫ</span>
                    )}
                  </div>
                  <div className="text-[9px] text-dim tracking-wider mt-0.5 truncate">
                    {u.login} · {u.system === "DND" ? "ЭЛАРИЯ" : "ГОЛАРИОН"}
                  </div>
                  {/* время в архиве / последний визит */}
                  {isOnline && pres ? (
                    <div className="text-[9px] mt-0.5" style={{ color: "var(--green)" }}>
                      ⏱ в архиве: {formatDuration(Date.now() - pres.since)}
                    </div>
                  ) : lastSeenMap[u.login] ? (
                    <div className="text-[9px] text-dim italic mt-0.5">
                      ⚑ был в сети: {formatLastSeen(lastSeenMap[u.login])}
                    </div>
                  ) : null}
                  {char ? (
                    <div
                      className="text-[10px] mt-1 truncate"
                      style={{ color }}
                      title="Персонаж стража"
                    >
                      {char.sigil} {char.name}
                    </div>
                  ) : (
                    <div className="text-[10px] text-dim italic mt-1 truncate">
                      без персонажа
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                    <span className="chip text-[9px]" style={{ color, borderColor: color }}>
                      {u.system}
                    </span>
                    {daysInArchive(u.createdAt) > 0 && (
                      <span
                        className="chip text-[9px]"
                        title={`В архиве ${daysInArchive(u.createdAt)} дн. (с ${formatDateRu(u.createdAt)})`}
                      >
                        ⌛ {daysInArchive(u.createdAt)}д
                      </span>
                    )}
                    {u.summary ? (
                      <>
                        <span className="chip chip-warn text-[9px]">🏆 {u.summary.achievements}</span>
                        <span className="chip chip-ok text-[9px]">🧩 {u.summary.shards}</span>
                      </>
                    ) : (
                      <span className="text-[9px] text-dim italic">новичок</span>
                    )}
                    {/* изгнание работает только через socket-сервис */}
                    {isOnline && !isSelf && isAdmin && presenceBackend === "socket" && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          kickUser(u.login);
                          pushToast({
                            kind: "warn",
                            title: "РИТУАЛ ИЗГНАНИЯ",
                            body: `${u.displayName} изгнан из архива.`,
                          });
                          sfx.thud();
                        }}
                        className="chip chip-err text-[9px] cursor-pointer hover:opacity-80"
                        title="Изгнать стража из архива"
                      >
                        ⏻ ИЗГНАТЬ
                      </button>
                    )}
                    {openDossier && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewUser(u);
                        }}
                        className="chip chip-cyan text-[9px] cursor-pointer hover:opacity-80"
                        title="Открыть полное досье стража"
                      >
                        👁 ДОСЬЕ
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ─── админ-панель ─── */}
      {isAdmin && (
        <AdminPanel
          users={users ?? []}
          characters={characters ?? []}
          system={system}
        />
      )}

      {/* ─── обнуление прогресса: свёрнуто, чтобы не нажать случайно ─── */}
      <details className="profile-danger panel clip-hud-sm">
        <summary>Обнулить прогресс в этом мире</summary>
        <div className="flex items-center gap-3 flex-wrap mt-3">
          <div className="flex-1 min-w-[220px] text-sm text-dim">
            Сотрёт достижения, осколки, снятые печати и разгадки этого мира. Вернуть их будет нельзя.
          </div>
          {confirmReset ? (
            <button
              onClick={doReset}
              disabled={resetting}
              className="btn-crt btn-red clip-hud-sm px-4 py-2 text-xs shrink-0 disabled:opacity-40 disabled:cursor-default animate-pulse"
              aria-label="Подтвердить сброс прогресса"
            >
              {resetting ? "▸ Обнуление…" : "☢ Да, стереть всё"}
            </button>
          ) : (
            <button
              onClick={armReset}
              className="btn-crt btn-red clip-hud-sm px-4 py-2 text-xs shrink-0"
              aria-label="Сбросить прогресс до нуля"
            >
              ☢ Сбросить прогресс
            </button>
          )}
        </div>
      </details>

      {/* модалка чужого профиля (только админ) */}
      {viewUser && isAdmin && (
        <UserProfileModal
          target={viewUser}
          requester={user?.login ?? ""}
          onClose={() => setViewUser(null)}
        />
      )}

      {/* модалка досье своего персонажа — с правом редактирования */}
      {/* v5.7.2 — стабильный onClose (useCallback): инлайн-стрелка + ре-рендеры
          секции могли оставить модалку в невидимом backdrop-out (баг «архив завис») */}
      {myDossierOpen && myCharacterCard &&
        typeof document !== "undefined" &&
        createPortal(
          <RecordModal
            record={myCharacterCard}
            onClose={closeMyDossier}
          />,
          document.body
        )}
    </section>
  );
}
