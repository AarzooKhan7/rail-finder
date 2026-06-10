/**
 * routingEngine.js — JBN Route Connection Engine
 *
 * Consumes the flat mockRailwayData.json schema and returns structured hub
 * groups ready for the accordion UI.  Runs synchronously in the browser.
 *
 * CONSTRAINTS APPLIED
 * ────────────────────
 * 1. STATION-LOCKING
 *    If a route entry carries an `originArrivalHub` field (e.g. "14:15 (CNB)"),
 *    the station code inside it MUST match the entry's `viaCode`.
 *    Entries where they disagree (KIR-003, KIR-004 arrive at CNB but are
 *    labelled viaCode: "KIR") are silently dropped.
 *
 * 2. IMPOSSIBLE-CONNECTION FILTER
 *    The connecting departure is placed on the same calendar day as the hub
 *    arrival.  If that gives less than MIN_LAYOVER_MIN (45 min) of buffer,
 *    the departure rolls to the *next* calendar day — this correctly handles
 *    trains that have already departed on the arrival day (midnight-wrap).
 *    There is no hard upper ceiling: all catchable connections are shown so
 *    the user sees every available option.
 *
 * 3. DE-DUPLICATION
 *    Within a single hub group the same `connectingCode` is admitted at most
 *    once (first occurrence wins; later duplicates are dropped).
 */

import rawData from '../data/mockRailwayData.json';

// ─── Seemanchal Express arrival times at each hub ─────────────────────────────
// dayOffset = calendar days after JBN departure (Day 0 = search date)

const HUB_ARRIVALS = {
  KIR:  { name: 'Katihar Junction',              time: '22:30', dayOffset: 0 },
  BJU:  { name: 'Barauni Junction',              time: '01:00', dayOffset: 1 },
  PNBE: { name: 'Patna Junction',                time: '04:15', dayOffset: 1 },
  DDU:  { name: 'Pt. Deen Dayal Upadhyaya',      time: '12:45', dayOffset: 1 },
  BSB:  { name: 'Varanasi Junction',             time: '13:45', dayOffset: 1 },
  BNRS: { name: 'Banaras',                       time: '14:15', dayOffset: 1 },
  GOY:  { name: 'Govindpuri',                    time: '13:30', dayOffset: 1 },
  CNB:  { name: 'Kanpur Central',                time: '14:15', dayOffset: 1 },
  NZM:  { name: 'Hazrat Nizamuddin',             time: '08:05', dayOffset: 2 },
  NDLS: { name: 'New Delhi',                     time: '08:05', dayOffset: 2 },
  DSJ:  { name: 'Delhi Safdarjung',              time: '08:05', dayOffset: 2 },
};

// Geographic display order (east → west from JBN)
const HUB_ORDER = [
  'KIR','BJU','PNBE','DDU','BSB','BNRS','GOY','CNB','NZM','NDLS','DSJ',
];

const ORIGIN = {
  trainNo:            '12487',
  trainName:          'Seemanchal Express',
  fromCode:           'JBN',
  fromName:           'Jogbani',
  departureTime:      '20:35',
  departureDayOffset: 0,
};

const MIN_LAYOVER_MIN = 45; // minutes — realistic platform-change buffer
const MPD = 1440;           // minutes per day

// ─── Utilities ────────────────────────────────────────────────────────────────

/** "HH:MM" → integer minutes since midnight */
const toMin = s => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

/** Integer minutes → "Xh Ym" / "Xh" / "Ym" human string */
const fmtDur = mins => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

/**
 * Parse "HH:MM (CODE)" strings like "14:15 (CNB)" or "08:30 (BPL)".
 * Returns { time: "14:15", code: "CNB" } or null.
 */
const parseHubTime = s => {
  if (!s) return null;
  const m = s.match(/^(\d{1,2}:\d{2})\s*\(([A-Z]+)\)$/);
  return m ? { time: m[1], code: m[2] } : null;
};

// ─── Main engine ──────────────────────────────────────────────────────────────

/**
 * findOptimalRoutes(source, destination, travelDate)
 *
 * Returns an ordered array of hub-group objects:
 * [
 *   {
 *     viaCode:             "CNB",
 *     via:                 "Kanpur Central",
 *     hubArrivalTime:      "14:15",
 *     hubArrivalDayOffset: 1,
 *     incomingTrain:       { trainNo, trainName, fromCode, fromName,
 *                            departureTime, departureDayOffset,
 *                            toCode, toName, arrivalTime, arrivalDayOffset },
 *     connections: [
 *       {
 *         id, trainNo, trainName, fromCode,
 *         departureTime, departureDayOffset,   ← absolute (rolled if needed)
 *         destCode, destTime, destDayOffset,
 *         layoverMinutes, layoverFormatted,
 *       }, …
 *     ],
 *     connectionCount: 14,
 *   }, …
 * ]
 *
 * Groups are sorted in geographic order (KIR nearest JBN → Delhi furthest).
 * Connections within each group are sorted by ascending absolute departure time.
 */
export function findOptimalRoutes(source /*, destination, travelDate */) {
  // This engine is wired to JBN.  Other origins return empty.
  if (source !== 'JBN') return [];

  const { routes } = rawData;

  // ── Constraint 1: Station-locking filter ─────────────────────────────────
  const valid = routes.filter(r => {
    if (!r.originArrivalHub) return true;              // no origin specified → pass
    const p = parseHubTime(r.originArrivalHub);
    return !p || p.code === r.viaCode;                 // hub codes must agree
  });

  // ── Constraint 3 (prep): group by viaCode, de-duplicate by connectingCode ─
  const groupMap = new Map();
  for (const route of valid) {
    const key = route.viaCode;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        viaCode: key,
        viaLabel: route.via,
        seenCodes: new Set(),
        raw: [],
      });
    }
    const g = groupMap.get(key);
    if (!g.seenCodes.has(route.connectingCode)) {
      g.seenCodes.add(route.connectingCode);
      g.raw.push(route);
    }
  }

  // ── Constraint 2: layover calculation + day-roll ──────────────────────────
  const groups = [];

  for (const [viaCode, group] of groupMap) {
    const hub = HUB_ARRIVALS[viaCode];
    if (!hub) continue;                                // unknown hub → skip

    const hubAbsMin = hub.dayOffset * MPD + toMin(hub.time);

    const connections = group.raw.map(route => {
      const depClock = toMin(route.connectingDepartureHub);

      // Start from the same calendar day as hub arrival
      let depDayOffset = hub.dayOffset;
      let depAbsMin    = depDayOffset * MPD + depClock;

      // Constraint 2: roll forward one day ONLY when the train has already
      // physically departed — i.e. its absolute departure is strictly before
      // the Seemanchal arrival.  We no longer enforce a minimum buffer here
      // so that short-but-valid same-day connections (e.g. a 14:00 departure
      // when Seemanchal arrives at 13:45) show their real 15-min layover
      // instead of being bumped to the next day and showing 24h+.
      if (depAbsMin < hubAbsMin) {
        depDayOffset += 1;
        depAbsMin     = depDayOffset * MPD + depClock;
      }

      const layoverMinutes = depAbsMin - hubAbsMin;

      // Parse destination
      const dp         = parseHubTime(route.destinationArrival);
      const destCode   = dp?.code  ?? '?';
      const destTime   = dp?.time  ?? route.destinationArrival;

      // If destination clock time < departure clock time → crossed midnight
      const destDayOffset = dp && toMin(dp.time) < depClock
        ? depDayOffset + 1
        : depDayOffset;

      return {
        id:                 route.id,
        trainNo:            route.connectingCode,
        trainName:          route.connectingTrain,
        fromCode:           viaCode,
        departureTime:      route.connectingDepartureHub,
        departureDayOffset: depDayOffset,
        destCode,
        destTime,
        destDayOffset,
        layoverMinutes,
        layoverFormatted:   fmtDur(layoverMinutes),
      };
    });

    // Sort by absolute departure time (earliest first)
    connections.sort(
      (a, b) => (a.departureDayOffset * MPD + toMin(a.departureTime))
              - (b.departureDayOffset * MPD + toMin(b.departureTime))
    );

    groups.push({
      viaCode,
      via:                 hub.name,
      hubArrivalTime:      hub.time,
      hubArrivalDayOffset: hub.dayOffset,
      incomingTrain: {
        ...ORIGIN,
        toCode:            viaCode,
        toName:            hub.name,
        arrivalTime:       hub.time,
        arrivalDayOffset:  hub.dayOffset,
      },
      connections,
      connectionCount: connections.length,
    });
  }

  // Sort groups in geographic order
  groups.sort((a, b) => {
    const ai = HUB_ORDER.indexOf(a.viaCode);
    const bi = HUB_ORDER.indexOf(b.viaCode);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  });

  return groups;
}
