import { AlertTriangle, Crosshair, Flame, Pause, Shield, ShoppingBag } from 'lucide-react';
import { ENGINE_TUNING } from '../game/config';
import { formatTime } from '../game/storage';
import { HUDState, StanceType, WeaponId } from '../game/types';

interface GameHUDProps {
  hud: HUDState;
  onPause: () => void;
  onOpenArmory: () => void;
  onStance: (s: StanceType) => void;
  onSwitchWeapon: (w: WeaponId) => void;
}

const STANCES: { id: StanceType; key: string; label: string }[] = [
  { id: 'FOLLOW', key: 'Z', label: 'FOLLOW' },
  { id: 'HOLD', key: 'X', label: 'HOLD' },
  { id: 'FOCUS', key: 'C', label: 'FOCUS' },
  { id: 'REGROUP', key: 'V', label: 'REGROUP' },
];

export function GameHUD({ hud, onPause, onOpenArmory, onStance, onSwitchWeapon }: GameHUDProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100));
  const spreadPx = Math.max(4, 7 + hud.spreadPct * 14);
  const hitColor =
    hud.hitMarker?.kind === 'kill'
      ? '#EF4444'
      : hud.hitMarker?.kind === 'crit'
        ? '#FBBF24'
        : hud.hitMarker?.kind === 'armor'
          ? '#38BDF8'
          : '#FFFFFF';

  const dmgArcRot = hud.damageAngleRad !== null ? (hud.damageAngleRad * 180) / Math.PI : 0;
  const distDisplay = hud.gateOpen ? hud.gateDistMeters : hud.relicDistMeters;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Low-HP / Hazard edge vignette */}
      {hud.lowHpWarning && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ boxShadow: 'inset 0 0 120px rgba(220, 38, 38, 0.58)' }}
        />
      )}

      {/* Damage screen flash */}
      {hud.damageFlash > 0.04 && (
        <div
          className="pointer-events-none absolute inset-0 bg-[#dc2626]"
          style={{ opacity: hud.damageFlash * 0.24 }}
        />
      )}

      {/* Slide speed vignette */}
      {hud.sliding && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ boxShadow: 'inset 0 0 95px rgba(245, 158, 11, 0.28)' }}
        />
      )}

      {/* Top Left: Region / Objective / Hostiles / Caches panel (exact requested anchor!) */}
      <div className="absolute left-5 top-4 flex flex-col gap-0.5 border border-white/18 bg-[#1e262e]/78 px-4 py-2.5 backdrop-blur-md">
        <div className="font-display text-sm font-bold tracking-wide text-[#f7f3eb]">
          REGION {hud.regionIndex + 1} · {hud.regionName.toUpperCase()}
        </div>
        <div className="font-display text-xs font-bold tracking-wide text-[#fbbf24]">
          {hud.gateOpen
            ? `OBJECTIVE: EXTRACT AT NORTH GATE (${distDisplay}m)`
            : `OBJECTIVE: LOCATE ${hud.relicName.toUpperCase()} (${distDisplay}m)`}
        </div>
        <div className="flex items-center gap-2 font-mono-num text-[11px] text-[#e2e8f0]">
          <span>
            Hostiles: {hud.enemiesRemaining}/{hud.totalEnemiesSpawned}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Caches Found: {hud.cachesFound}/{hud.cachesTotal}
          </span>
        </div>
      </div>

      {/* Top Center: Sleek Compass / Threat Strip */}
      <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="relative h-8 w-80 overflow-hidden border border-white/18 bg-[#1e262e]/74 backdrop-blur-md sm:w-[26rem]">
          {/* Compass tick marks */}
          <div className="absolute inset-x-0 bottom-0 flex justify-between px-3 opacity-35">
            {Array.from({ length: 19 }).map((_, i) => (
              <div
                key={i}
                className={`w-px bg-white ${i === 9 ? 'h-3' : i % 3 === 0 ? 'h-2' : 'h-1'}`}
              />
            ))}
          </div>
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[#fbbf24]/70" />

          {hud.radarBlips.map((b, idx) => {
            if (Math.abs(b.bearingDeg) > 95) return null;
            const pct = 50 + (b.bearingDeg / 90) * 46;
            if (b.kind === 'relic') {
              return (
                <div
                  key={`r-${idx}`}
                  className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center leading-none"
                  style={{ left: `${pct}%` }}
                >
                  <span className="h-2.5 w-2.5 rotate-45 bg-[#fbbf24] shadow-[0_0_8px_#fbbf24]" />
                  <span className="mt-0.5 font-mono-num text-[9px] font-bold text-[#fde68a]">
                    {Math.round(b.dist * 4)}m
                  </span>
                </div>
              );
            }
            if (b.kind === 'gate') {
              return (
                <div
                  key={`g-${idx}`}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 font-mono-num text-[9px] font-bold text-[#38bdf8]"
                  style={{ left: `${pct}%` }}
                >
                  ▲{Math.round(b.dist * 4)}m
                </div>
              );
            }
            if (b.kind === 'cache') {
              return (
                <div
                  key={`c-${idx}`}
                  className="absolute top-2 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-[#fde047]"
                  style={{ left: `${pct}%` }}
                />
              );
            }
            if (b.kind === 'boss') {
              return (
                <div
                  key={`bo-${idx}`}
                  className="absolute top-1.5 h-3 w-3 -translate-x-1/2 bg-[#ef4444] ring-2 ring-[#fde047]"
                  style={{ left: `${pct}%` }}
                />
              );
            }
            if (b.kind === 'bot') {
              return (
                <div
                  key={`bt-${idx}`}
                  className="absolute bottom-1 h-2 w-2 -translate-x-1/2 rounded-full bg-[#38bdf8]"
                  style={{ left: `${pct}%` }}
                />
              );
            }
            return (
              <div
                key={`e-${idx}`}
                className="absolute top-2 h-1.5 w-1.5 -translate-x-1/2 bg-[#ef4444]"
                style={{ left: `${pct}%` }}
              />
            );
          })}
        </div>

        {/* Boss HP Bar */}
        {hud.bossHpPct !== null && hud.bossName && (
          <div className="w-80 border border-[#f59e0b]/45 bg-[#16130f]/88 px-3 py-1.5 sm:w-[26rem]">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-display font-bold tracking-wide text-[#fde047]">{hud.bossName}</span>
              <span className="font-mono-num text-[11px] text-[#d6cfc2]">Phase {hud.bossPhase}/3</span>
            </div>
            <div className="h-2 w-full bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-[#dc2626] via-[#f59e0b] to-[#fde047] transition-all duration-100"
                style={{ width: `${Math.max(0, hud.bossHpPct * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Top Right: Credits / Timer / Armory / Pause */}
      <div className="pointer-events-auto absolute right-5 top-4 flex items-center gap-2.5 border border-white/18 bg-[#1e262e]/78 px-3.5 py-2 backdrop-blur-md">
        <div className="text-right font-mono-num leading-tight">
          <div className="text-xs font-bold text-[#f7f3eb]">CREDITS: {hud.credits.toLocaleString()}</div>
          <div className="text-[11px] text-[#cbd5e1]">TIME: {formatTime(hud.runTimeSec)}</div>
        </div>
        <button
          onClick={onOpenArmory}
          className="flex h-8 items-center gap-1 border border-[#f59e0b]/45 bg-[#f59e0b]/15 px-2.5 text-[11px] font-semibold text-[#fde68a] transition-colors hover:bg-[#f59e0b]/30"
          title="Open Field Armory (B / Tab)"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Armory</span>
        </button>
        <button
          onClick={onPause}
          className="flex h-8 w-8 items-center justify-center border border-white/18 text-[#e2e8f0] transition-colors hover:bg-white/12"
          aria-label="Pause game"
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Squad / Tactical Callout Feed */}
      {hud.callouts.length > 0 && (
        <div className="absolute left-5 top-28 flex max-w-xs flex-col gap-1.5">
          {hud.callouts.map((c) => (
            <div
              key={c.id}
              className="border border-white/14 bg-[#161a1f]/80 px-3 py-1.5 text-xs backdrop-blur-sm"
            >
              <span
                className={`mr-1.5 font-semibold ${
                  c.tone === 'warn'
                    ? 'text-[#f87171]'
                    : c.tone === 'loot'
                      ? 'text-[#fde047]'
                      : 'text-[#38bdf8]'
                }`}
              >
                {c.speaker}:
              </span>
              <span className="text-[#f7f3eb]">{c.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Center Dynamic Crosshair + Hit-Marker + Directional Damage Arc */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        {hud.damageFlash > 0.12 && hud.damageAngleRad !== null && (
          <div
            className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2"
            style={{
              transform: `translate(-50%, -50%) rotate(${dmgArcRot + 90}deg)`,
              opacity: hud.damageFlash,
            }}
          >
            <div className="mx-auto h-1.5 w-11 bg-[#ef4444]" />
          </div>
        )}

        <div className="relative h-0 w-0">
          <div className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fef3c7]" />
          <div className="absolute h-0.5 w-2.5 -translate-y-1/2 bg-[#f7f3eb]/90" style={{ left: `${spreadPx}px` }} />
          <div className="absolute h-0.5 w-2.5 -translate-y-1/2 bg-[#f7f3eb]/90" style={{ right: `${spreadPx}px` }} />
          <div className="absolute h-2.5 w-0.5 -translate-x-1/2 bg-[#f7f3eb]/90" style={{ top: `${spreadPx}px` }} />
          <div className="absolute h-2.5 w-0.5 -translate-x-1/2 bg-[#f7f3eb]/90" style={{ bottom: `${spreadPx}px` }} />
        </div>

        {hud.hitMarker && (
          <svg
            key={hud.hitMarker.seq}
            className="animate-hit-pulse absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2"
            viewBox="0 0 36 36"
          >
            <line x1="7" y1="7" x2="14" y2="14" stroke={hitColor} strokeWidth="2.5" />
            <line x1="29" y1="7" x2="22" y2="14" stroke={hitColor} strokeWidth="2.5" />
            <line x1="7" y1="29" x2="14" y2="22" stroke={hitColor} strokeWidth="2.5" />
            <line x1="29" y1="29" x2="22" y2="22" stroke={hitColor} strokeWidth="2.5" />
          </svg>
        )}

        {hud.telegraphWarning && (
          <div className="absolute left-1/2 top-12 -translate-x-1/2 whitespace-nowrap text-[11px] font-bold text-[#fde047]">
            Incoming Fire
          </div>
        )}
      </div>

      {/* Interact / Mantle / Revive Prompt */}
      {hud.interactPrompt && (
        <div className="absolute left-1/2 top-[60%] -translate-x-1/2 border border-[#f59e0b]/65 bg-[#12100d]/90 px-4 py-1.5 text-xs font-semibold text-[#fde68a]">
          {hud.interactPrompt}
        </div>
      )}

      {/* Pointer Lock / Control Tip */}
      {!hud.pointerLocked && hud.phase === 'PLAYING' && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#14181e]/72 px-3 py-1 text-[11px] text-[#e2e8f0]">
          Click to lock mouse aim · Hold Alt/T to ADS · Ctrl Crouch · B Armory
        </div>
      )}

      {/* Bottom Left: Framed Operative Portrait + Shield/Health/Dash bars + Status Warning Icons */}
      <div className="absolute bottom-4 left-5 flex items-end gap-2">
        <div className="flex items-end gap-3 border border-white/18 bg-[#1e262e]/82 p-2.5 backdrop-blur-md">
          <div
            className="relative h-20 w-20 shrink-0 overflow-hidden border border-[#f59e0b]/45 bg-[#1c1915]"
            style={{
              transform: hud.portraitPulse > 0.05 ? `scale(${1 + hud.portraitPulse * 0.05})` : undefined,
              filter:
                hud.damageFlash > 0.2
                  ? 'brightness(1.2) sepia(0.6) hue-rotate(-30deg)'
                  : hud.muzzleFlash > 0.2
                    ? 'brightness(1.22)'
                    : undefined,
            }}
          >
            <img
              src={ENGINE_TUNING.heroPortraitUrl}
              alt="Operative portrait"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
            {hud.carryingRelic && (
              <div className="absolute inset-x-0 bottom-0 bg-[#f59e0b]/92 py-0.5 text-center text-[9px] font-bold text-[#0e0c0a]">
                RELIC
              </div>
            )}
          </div>

          <div className="flex w-44 flex-col gap-1.5 pb-0.5">
            {/* Shield */}
            <div>
              <div className="mb-0.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="flex items-center gap-1 text-[#7dd3fc]">
                  <Shield className="h-3 w-3" /> SHIELD
                </span>
                <span className="font-mono-num text-[#e0f2fe]">
                  {hud.shield} / {hud.maxShield}
                </span>
              </div>
              <div className="h-2 w-full bg-black/45">
                <div className="h-full bg-[#38bdf8] transition-all duration-75" style={{ width: `${shieldPct}%` }} />
              </div>
            </div>

            {/* Health */}
            <div>
              <div className="mb-0.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-[#fca5a5]">HEALTH</span>
                <span className="font-mono-num text-[#f7f3eb]">
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>
              <div className="h-2.5 w-full bg-black/45">
                <div
                  className="h-full bg-gradient-to-r from-[#dc2626] to-[#f97316] transition-all duration-75"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {/* Dash */}
            <div className="flex items-center gap-2 text-[10px] font-semibold text-[#e2e8f0]">
              <span>DASH:</span>
              <div className="h-1.5 flex-1 bg-black/45">
                <div className="h-full bg-[#f59e0b]" style={{ width: `${hud.dashCharge * 100}%` }} />
              </div>
              <span className="font-mono-num text-[#fde68a]">
                {hud.dashCharge >= 1 ? 'READY' : `${Math.round(hud.dashCharge * 100)}%`}
              </span>
            </div>
          </div>
        </div>

        {/* Compact Status Warning Icons next to portrait (shield break / hazard / heat) */}
        <div className="flex flex-col gap-1 pb-1">
          {hud.shieldWarning && (
            <div className="flex h-6 w-6 items-center justify-center border border-[#ef4444]/60 bg-[#1e1212]/85 text-[#f87171]">
              <AlertTriangle className="h-3.5 w-3.5" />
            </div>
          )}
          {hud.hazardWarning && (
            <div className="flex h-6 w-6 items-center justify-center border border-[#f59e0b]/60 bg-[#1e1810]/85 text-[#fbbf24]">
              <Flame className="h-3.5 w-3.5" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Center: VEX & KORA Squad Bars + Stance Buttons */}
      <div className="pointer-events-auto absolute bottom-4 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1.5 border border-white/18 bg-[#1e262e]/82 px-3.5 py-2 backdrop-blur-md lg:flex">
        <div className="flex items-center gap-4">
          {hud.bots.map((b) => (
            <div key={b.id} className="flex w-28 flex-col gap-0.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span style={{ color: b.downed ? '#f59e0b' : b.color }}>
                  {b.name}
                  {b.reloading && !b.downed && (
                    <span className="ml-1 text-[9px] font-normal text-[#cbd5e1]">RLD</span>
                  )}
                </span>
                <span className="font-mono-num text-[#f7f3eb]">{b.downed ? 'DOWN' : b.hp}</span>
              </div>
              <div className="h-1.5 w-full bg-black/45">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.max(0, (b.hp / Math.max(1, b.maxHp)) * 100)}%`,
                    backgroundColor: b.downed ? '#f59e0b' : b.isAndroid ? '#38bdf8' : '#22c55e',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1 pt-0.5">
          {STANCES.map((s) => {
            const active = hud.stance === s.id;
            return (
              <button
                key={s.id}
                onClick={() => onStance(s.id)}
                className={`whitespace-nowrap px-2 py-0.5 font-display text-[11px] font-bold tracking-wide transition-colors ${
                  active
                    ? 'bg-[#f59e0b] text-[#0e0c0a]'
                    : 'bg-white/8 text-[#e2e8f0] hover:bg-white/16'
                }`}
              >
                [{s.key}] {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Right: Arc Rail-Pistol + Ammo + EMP + Weapon Slots */}
      <div className="pointer-events-auto absolute bottom-4 right-5 flex flex-col items-end gap-1.5 border border-white/18 bg-[#1e262e]/82 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <Crosshair className="h-3.5 w-3.5 text-[#38bdf8]" />
          <span className="font-display text-lg font-extrabold tracking-wide text-[#f7f3eb]">
            {hud.activeWeapon.name.toUpperCase()}
          </span>
          {hud.activeWeaponState.element !== 'NONE' && (
            <span
              className="text-[11px] font-bold"
              style={{
                color:
                  hud.activeWeaponState.element === 'INCENDIARY'
                    ? '#fb923c'
                    : hud.activeWeaponState.element === 'CRYO'
                      ? '#38bdf8'
                      : '#fde047',
              }}
            >
              · {hud.activeWeaponState.element}
            </span>
          )}
        </div>

        <div className="flex items-baseline gap-1.5 font-mono-num">
          <span
            className={`text-4xl font-bold leading-none ${
              hud.activeWeaponState.mag === 0 ? 'text-[#ef4444]' : 'text-[#f7f3eb]'
            }`}
          >
            {hud.activeWeaponState.mag}
          </span>
          <span className="text-base text-[#cbd5e1]">/ {hud.activeWeaponState.reserve}</span>
        </div>

        {hud.reloadingPct > 0 ? (
          <div className="h-1.5 w-40 bg-black/45">
            <div className="h-full bg-[#38bdf8]" style={{ width: `${hud.reloadingPct * 100}%` }} />
          </div>
        ) : (
          <div className="text-[10px] font-semibold text-[#e2e8f0]">
            [Q/RMB] {hud.activeWeapon.altName.toUpperCase()} -{' '}
            <span className={hud.activeWeaponState.altCooldown <= 0 ? 'text-[#7dd3fc]' : 'text-[#a8a092]'}>
              {hud.activeWeaponState.altCooldown > 0
                ? `${hud.activeWeaponState.altCooldown.toFixed(1)}s`
                : 'READY'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1 pt-0.5">
          {hud.allWeapons.map((w, idx) => {
            const active = w.def.id === hud.activeWeapon.id;
            return (
              <button
                key={w.def.id}
                onClick={() => onSwitchWeapon(w.def.id)}
                className={`whitespace-nowrap px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#f59e0b] text-[#0e0c0a]'
                    : 'bg-white/8 text-[#e2e8f0] hover:bg-white/16'
                }`}
              >
                {idx + 1} {w.def.shortName}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
