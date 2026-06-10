/**
 * SearchResults.jsx — Grouped accordion view of JBN train connections
 *
 * DATA FLOW
 * ─────────
 * URL params (source, destination, date)
 *   → findOptimalRoutes()  [synchronous, no network call]
 *   → useMemo groups array
 *   → PathGroupCard[] (one per hub, independent toggle state)
 *       → IncomingLegCard (Seemanchal Express)
 *       → ConnectionCard[] (connecting trains, sorted by dep time)
 */

import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { findOptimalRoutes } from '../services/routingEngine';

// ─── Shared atom components ───────────────────────────────────────────────────

function Icon({ name, className = '' }) {
  return (
    <span className={`material-symbols-outlined leading-none select-none ${className}`}>
      {name}
    </span>
  );
}

/** "+1d" / "+2d" day-offset pill shown next to clock times */
function DayBadge({ offset }) {
  if (!offset) return null;
  return (
    <span className="ml-0.5 inline-block px-1 py-px text-[9px] font-black rounded-md
                     bg-blue-100 text-blue-700 align-middle leading-tight">
      +{offset}d
    </span>
  );
}

/** Colour-coded destination station badge */
const DEST_COLOR = {
  RKMP: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  BPL:  'bg-sky-100     text-sky-800     border-sky-200',
  SHRN: 'bg-slate-100   text-slate-500   border-slate-200',
};

function DestBadge({ code }) {
  const cls = DEST_COLOR[code] ?? DEST_COLOR.SHRN;
  return (
    <span className={`inline-block px-1.5 py-0.5 text-[9px] font-black uppercase
                      tracking-wide rounded border ${cls}`}>
      {code}
    </span>
  );
}

// ─── Layover badge (amber-scaled by wait length) ──────────────────────────────

function LayoverBadge({ minutes, formatted }) {
  const cls =
    minutes < 120  ? 'bg-green-50  border-green-200  text-green-700'  :
    minutes < 360  ? 'bg-amber-50  border-amber-200  text-amber-700'  :
                     'bg-orange-50 border-orange-200 text-orange-700';
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full
                      text-[11px] font-bold border ${cls}`}>
      <Icon name="schedule" className="text-[13px]" />
      {formatted} layover
    </span>
  );
}

// ─── Incoming leg card (Seemanchal Express) ───────────────────────────────────

function IncomingLegCard({ train }) {
  return (
    <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 mb-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Icon name="train" className="text-blue-600 text-[18px]" />
          <span className="font-black text-slate-800 text-sm leading-tight">
            {train.trainNo} · {train.trainName}
          </span>
        </div>
        <span className="text-[9px] font-black uppercase tracking-widest
                         bg-blue-200 text-blue-800 px-2 py-0.5 rounded-full">
          Incoming Train
        </span>
      </div>

      {/* Timeline bar */}
      <div className="flex items-center gap-3">
        {/* Origin */}
        <div className="text-center flex-shrink-0 w-16">
          <p className="text-lg font-black text-slate-900 leading-tight tabular-nums">
            {train.departureTime}
          </p>
          <p className="text-xs font-bold text-slate-500 mt-0.5">{train.fromCode}</p>
          <p className="text-[10px] text-slate-400 leading-tight">{train.fromName}</p>
        </div>

        {/* Dashed line */}
        <div className="flex-1 flex items-center gap-1 min-w-0">
          <div className="flex-1 border-t-2 border-dashed border-blue-300" />
          <Icon name="arrow_forward" className="text-blue-400 text-[14px] flex-shrink-0" />
          <div className="flex-1 border-t-2 border-dashed border-blue-300" />
        </div>

        {/* Destination hub */}
        <div className="text-center flex-shrink-0 w-16">
          <p className="text-lg font-black text-slate-900 leading-tight tabular-nums">
            {train.arrivalTime}
            <DayBadge offset={train.arrivalDayOffset} />
          </p>
          <p className="text-xs font-bold text-slate-500 mt-0.5">{train.toCode}</p>
          <p className="text-[10px] text-slate-400 leading-tight truncate">
            {train.toName}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Single connecting train card ─────────────────────────────────────────────

function ConnectionCard({ conn }) {
  return (
    <div className="rounded-xl bg-white border border-slate-200 p-4
                    hover:shadow-sm transition-shadow duration-150">
      {/* Train header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <Icon name="directions_railway" className="text-slate-400 text-[16px] flex-shrink-0" />
          <span className="font-black text-slate-800 text-sm leading-tight">
            {conn.trainNo} · {conn.trainName}
          </span>
        </div>
        <DestBadge code={conn.destCode} />
      </div>

      {/* Timeline */}
      <div className="flex items-center gap-3">
        {/* Departure from hub */}
        <div className="text-center flex-shrink-0 w-16">
          <p className="text-base font-black text-slate-800 leading-tight tabular-nums">
            {conn.departureTime}
            <DayBadge offset={conn.departureDayOffset} />
          </p>
          <p className="text-[11px] font-bold text-slate-500 mt-0.5">{conn.fromCode}</p>
        </div>

        {/* Track */}
        <div className="flex-1 flex items-center gap-1 min-w-0">
          <div className="flex-1 h-px bg-slate-200" />
          <Icon name="arrow_forward" className="text-slate-300 text-[12px] flex-shrink-0" />
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        {/* Arrival at destination */}
        <div className="text-center flex-shrink-0 w-16">
          <p className="text-base font-black text-slate-800 leading-tight tabular-nums">
            {conn.destTime}
            <DayBadge offset={conn.destDayOffset} />
          </p>
          <p className="text-[11px] font-bold text-slate-500 mt-0.5">{conn.destCode}</p>
        </div>
      </div>

      {/* Layover */}
      <div className="mt-3">
        <LayoverBadge minutes={conn.layoverMinutes} formatted={conn.layoverFormatted} />
      </div>
    </div>
  );
}

// ─── Accent palette — cycles through hubs ────────────────────────────────────

const ACCENT_DOT = [
  'bg-brand-500', 'bg-violet-500', 'bg-amber-500',
  'bg-emerald-500', 'bg-rose-500', 'bg-cyan-500',
  'bg-orange-500', 'bg-indigo-500', 'bg-teal-500',
  'bg-pink-500', 'bg-lime-500',
];

// ─── Parent group card (accordion) ───────────────────────────────────────────

function PathGroupCard({ group, accentIndex, isOpen, onToggle, isFirst }) {
  const dot = ACCENT_DOT[accentIndex % ACCENT_DOT.length];

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm
                    overflow-hidden">

      {/* ── Header (click to toggle) ── */}
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-5 py-4 text-left
                   hover:bg-slate-50 transition-colors duration-150 focus:outline-none
                   focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset"
        aria-expanded={isOpen}
      >
        {/* Coloured dot */}
        <span className={`w-3 h-3 rounded-full flex-shrink-0 ${dot}`} />

        {/* Hub info */}
        <div className="flex-1 min-w-0 text-left">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <h3 className="font-black text-slate-800 text-sm leading-tight">
              Route via {group.via}
            </h3>
            <span className="text-[10px] font-bold text-slate-400">({group.viaCode})</span>
            {isFirst && (
              <span className="text-[9px] font-black bg-emerald-100 text-emerald-700
                               px-1.5 py-0.5 rounded-full">
                Closest Hub
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
            <span className="font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
              {group.connectionCount}&nbsp;
              {group.connectionCount === 1 ? 'train' : 'trains'}
            </span>
            <span>
              Seemanchal arrives{' '}
              <strong className="text-slate-700">{group.hubArrivalTime}</strong>
              {group.hubArrivalDayOffset > 0 && (
                <span className="ml-0.5 text-blue-600 font-bold">
                  +{group.hubArrivalDayOffset}d
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Chevron — rotates when open */}
        <Icon
          name="expand_more"
          className={`text-slate-400 text-[22px] flex-shrink-0 transition-transform
                      duration-300 ${isOpen ? 'rotate-180' : 'rotate-0'}`}
        />
      </button>

      {/* ── Accordion body — CSS grid-rows animation (no JS height calc) ── */}
      <div
        className="grid transition-all duration-300 ease-in-out"
        style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
      >
        <div className="overflow-hidden">
          <div className="border-t border-slate-100 px-5 pt-4 pb-5">

            {/* Incoming leg */}
            <IncomingLegCard train={group.incomingTrain} />

            {/* Section divider */}
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-slate-100" />
              <span className="flex items-center gap-1 text-[10px] font-black
                               text-slate-400 uppercase tracking-widest">
                <Icon name="keyboard_double_arrow_down" className="text-[12px]" />
                {group.connectionCount}{' '}
                Connecting{' '}
                {group.connectionCount === 1 ? 'Train' : 'Trains'}
              </span>
              <div className="flex-1 h-px bg-slate-100" />
            </div>

            {/* Connecting trains */}
            <div className="space-y-3">
              {group.connections.map(conn => (
                <ConnectionCard key={conn.id} conn={conn} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function Skeleton() {
  const bar = cls => (
    <div className={`rounded-lg bg-slate-100 animate-pulse ${cls}`} />
  );
  return (
    <div className="space-y-4">
      {[1, 2, 3, 4].map(n => (
        <div key={n}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4">
            {bar('w-3 h-3 rounded-full flex-shrink-0')}
            <div className="flex-1 space-y-2">
              {bar('h-4 w-48')}
              {bar('h-3 w-36')}
            </div>
            {bar('w-5 h-5 rounded-full flex-shrink-0')}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SearchResults() {
  const [searchParams] = useSearchParams();
  const source      = searchParams.get('source')      ?? '';
  const destination = searchParams.get('destination') ?? '';
  const travelDate  = searchParams.get('date')        ?? '';

  // Independent per-group open/closed state.
  // Stored as a Set of viaCode strings — opening one group never affects others.
  const [openGroups, setOpenGroups] = useState(new Set());

  // Synchronous computation — no useEffect, no loading spinner needed.
  // useMemo ensures re-computation only when URL params change.
  const groups = useMemo(() => {
    if (!source) return [];
    try {
      return findOptimalRoutes(source, destination, travelDate);
    } catch (e) {
      console.error('routingEngine error:', e);
      return [];
    }
  }, [source, destination, travelDate]);

  // Auto-open the first (geographically closest) hub group on initial load
  // and whenever the search changes.
  useEffect(() => {
    if (groups.length > 0) {
      setOpenGroups(new Set([groups[0].viaCode]));
    }
  }, [groups]);

  function toggleGroup(key) {
    setOpenGroups(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  const totalConnections = groups.reduce((s, g) => s + g.connectionCount, 0);

  const friendlyDate = (() => {
    try {
      const [y, m, d] = travelDate.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });
    } catch { return travelDate; }
  })();

  // ── Guard: missing params ────────────────────────────────────────────────
  if (!source || !destination) {
    return (
      <div className="flex flex-col items-center justify-center gap-5 py-32 px-4">
        <Icon name="search" className="text-slate-300 text-[64px]" />
        <p className="font-bold text-slate-600">No search parameters found.</p>
        <Link to="/"
          className="px-6 py-3 bg-brand-600 text-white rounded-full text-sm font-bold
                     hover:bg-brand-700 transition-colors">
          ← Back to Search
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-64px)]">

      {/* ── Sticky header ── */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 sticky top-16 z-30">
        <div className="max-w-content mx-auto flex items-center justify-between
                        gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-black text-slate-800 leading-tight">
              <span className="text-brand-600">{source}</span>
              <span className="mx-2 text-slate-300">→</span>
              <span className="text-brand-600">{destination}</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {friendlyDate}
              {groups.length > 0 && (
                <>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <strong className="text-slate-700">{groups.length}</strong> junction hubs
                  <span className="mx-1 text-slate-300">·</span>
                  <strong className="text-slate-700">{totalConnections}</strong> connections
                </>
              )}
            </p>
          </div>

          <Link
            to={`/?source=${source}&destination=${destination}&date=${travelDate}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border
                       border-slate-200 text-slate-600 text-xs font-bold
                       hover:border-brand-300 hover:text-brand-600 transition-colors"
          >
            <Icon name="tune" className="text-[14px]" />
            Modify Search
          </Link>
        </div>
      </div>

      <div className="max-w-content mx-auto px-4 sm:px-6 py-6">

        {/* ── Expand / Collapse controls ── */}
        {groups.length > 0 && (
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <p className="text-xs text-slate-500">
              Routes grouped by junction hub — click any card to expand
            </p>
            <div className="flex items-center gap-2 text-xs font-bold">
              <button
                onClick={() => setOpenGroups(new Set(groups.map(g => g.viaCode)))}
                className="text-slate-500 hover:text-brand-600 transition-colors
                           flex items-center gap-1"
              >
                <Icon name="unfold_more" className="text-[14px]" />
                Expand all
              </button>
              <span className="text-slate-200">|</span>
              <button
                onClick={() => setOpenGroups(new Set())}
                className="text-slate-500 hover:text-brand-600 transition-colors
                           flex items-center gap-1"
              >
                <Icon name="unfold_less" className="text-[14px]" />
                Collapse all
              </button>
            </div>
          </div>
        )}

        {/* ── Hub group accordion cards ── */}
        {groups.length > 0 ? (
          <div className="space-y-4">
            {groups.map((group, gi) => (
              <PathGroupCard
                key={group.viaCode}
                group={group}
                accentIndex={gi}
                isOpen={openGroups.has(group.viaCode)}
                onToggle={() => toggleGroup(group.viaCode)}
                isFirst={gi === 0}
              />
            ))}
          </div>
        ) : (
          /* ── Empty state ── */
          <div className="flex flex-col items-center gap-4 py-20 text-center">
            <div className="w-20 h-20 rounded-full bg-amber-50 flex items-center
                            justify-center">
              <Icon name="search_off" className="text-amber-400 text-[36px]" />
            </div>
            <p className="font-bold text-slate-700">No routes found</p>
            <p className="text-sm text-slate-500 max-w-sm">
              No connections found from{' '}
              <strong>{source}</strong> to <strong>{destination}</strong>
              {travelDate && ` on ${friendlyDate}`}.
            </p>
            {source !== 'JBN' && (
              <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800
                            px-4 py-2 rounded-xl max-w-xs">
                💡 This demo is optimised for routes from{' '}
                <strong>JBN (Jogbani)</strong>. Try searching{' '}
                <Link to="/?source=JBN&destination=RKMP"
                  className="underline font-bold">JBN → RKMP</Link>.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
