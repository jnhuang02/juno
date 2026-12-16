import { useEffect, useMemo, useRef, useState } from "react";
import { PITCHERS, BATTERS } from "../data/pitchDemo";

/* Live next-pitch demo: calls the deployed model (AWS Lambda behind API Gateway).
   The API is throttled to ~1 request/s, so requests are debounced and a 429 is
   retried after a short wait. */
const API_URL = "https://1lpv8kqaue.execute-api.us-east-1.amazonaws.com/predict";

const CLASSES = ["FF", "SI", "FC", "SL", "CU", "CH", "FS"];
const NAMES = {
  FF: "Four-seam fastball", SI: "Sinker", FC: "Cutter", SL: "Slider",
  CU: "Curveball", CH: "Changeup", FS: "Splitter",
};
const SHORT = { ...NAMES, FF: "Four-seam" };
const RESULTS = [
  { key: "ball", label: "Ball" },
  { key: "called_strike", label: "Called strike" },
  { key: "swinging_strike", label: "Swinging strike" },
  { key: "foul", label: "Foul" },
];
const RESULT_LABEL = Object.fromEntries(RESULTS.map((r) => [r.key, r.label.toLowerCase()]));
// Rough locations: the demo only knows the result, not where the pitch crossed.
const LOCATION = {
  ball: { plate_x: 1.15, plate_z: 2.1 },
  called_strike: { plate_x: 0.45, plate_z: 2.4 },
  swinging_strike: { plate_x: 0.6, plate_z: 1.8 },
  foul: { plate_x: 0.25, plate_z: 2.6 },
};
const LEAGUE_SPEED = { FF: 94.5, SI: 93.8, FC: 89.2, SL: 85.6, CU: 79.8, CH: 85.9, FS: 86.4 };

const countAfter = (pitches) => {
  let balls = 0, strikes = 0;
  for (const p of pitches) {
    if (p.description === "ball") balls += 1;
    else if (p.description === "foul") strikes = Math.min(2, strikes + 1);
    else strikes += 1;
  }
  return { balls, strikes };
};

const Seg = ({ options, value, onChange, label }) => (
  <div className="pd-seg" role="group" aria-label={label}>
    {options.map((o) => (
      <button key={String(o.value)} type="button" aria-pressed={value === o.value}
        className={value === o.value ? "is-on" : ""} onClick={() => onChange(o.value)}>
        {o.label}
      </button>
    ))}
  </div>
);

const Field = ({ label, children }) => (
  <div className="pd-field">
    <span className="label">{label}</span>
    {children}
  </div>
);

const PitchDemo = () => {
  const [pitcherId, setPitcherId] = useState(PITCHERS.find((p) => p.name === "Dylan Cease")?.id ?? PITCHERS[0].id);
  const [batterId, setBatterId] = useState(BATTERS.find((b) => b.name === "Shohei Ohtani")?.id ?? BATTERS[0].id);
  const [inning, setInning] = useState(1);
  const [isTop, setIsTop] = useState(true);
  const [outs, setOuts] = useState(0);
  const [bases, setBases] = useState({ on_1b: false, on_2b: false, on_3b: false });
  const [scoreDiff, setScoreDiff] = useState(0);
  const [priorCount, setPriorCount] = useState(0); // pitches thrown in earlier innings
  const [atBat, setAtBat] = useState([]);           // this at-bat, oldest first
  const [earlier, setEarlier] = useState([]);       // earlier at-bats this game, oldest first
  const [pickType, setPickType] = useState(null);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState("idle");      // idle | loading | slow | busy | error
  const [ms, setMs] = useState(null);

  const pitcher = PITCHERS.find((p) => p.id === pitcherId);
  const batter = BATTERS.find((b) => b.id === batterId);
  const stand = batter.bats === "S" ? (pitcher.throws === "R" ? "L" : "R") : batter.bats;
  const arsenal = CLASSES.filter((c) => pitcher.speed[c] != null);
  const { balls, strikes } = countAfter(atBat);
  const over = balls >= 4 || strikes >= 3;
  const seasonTotal = CLASSES.reduce((s, c) => s + pitcher.counts[c], 0) || 1;

  const body = useMemo(() => {
    const history = [...earlier.map((p) => ({ ...p, same_at_bat: false })),
                     ...atBat.map((p) => ({ ...p, same_at_bat: true }))];
    return {
      pitcher_id: pitcher.id, batter_id: batter.id,
      state: {
        balls: Math.min(balls, 3), strikes: Math.min(strikes, 2), outs, inning, ...bases,
        score_diff: scoreDiff, is_top: isTop, stand, p_throws: pitcher.throws,
        pitch_number: atBat.length + 1, pitcher_game_pitch_count: priorCount + history.length,
      },
      pitcher_season_counts: pitcher.counts,
      pitcher_season_counts_2k: pitcher.counts2k,
      recent_pitches: history.slice(-8).reverse(),
    };
  }, [pitcher, batter, stand, balls, strikes, outs, inning, bases, scoreDiff, isTop, priorCount, atBat, earlier]);

  // Debounced fetch; aborts superseded requests and retries a throttled (429) one.
  const timer = useRef(null);
  useEffect(() => {
    if (over) return undefined;
    const ctrl = new AbortController();
    let slowTimer;
    const run = async (attempt = 0) => {
      setStatus("loading");
      slowTimer = setTimeout(() => setStatus("slow"), 1500);
      const t0 = performance.now();
      try {
        const res = await fetch(API_URL, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify(body), signal: ctrl.signal,
        });
        clearTimeout(slowTimer);
        if (res.status === 429 && attempt < 4) {
          setStatus("busy");
          timer.current = setTimeout(() => run(attempt + 1), 1200 * (attempt + 1));
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        setMs(Math.round(performance.now() - t0));
        setResult(data);
        setStatus("idle");
      } catch (e) {
        clearTimeout(slowTimer);
        if (e.name !== "AbortError") setStatus("error");
      }
    };
    timer.current = setTimeout(run, 450);
    return () => { ctrl.abort(); clearTimeout(timer.current); clearTimeout(slowTimer); };
  }, [body, over]);

  const changePitcher = (id) => {
    setPitcherId(id);
    setAtBat([]); setEarlier([]); setPickType(null);
  };
  const addPitch = (description) => {
    const type = pickType ?? arsenal[0];
    setAtBat((a) => [...a, {
      pitch_type: type, description,
      speed: pitcher.speed[type] ?? LEAGUE_SPEED[type], ...LOCATION[description],
    }]);
  };
  const nextAtBat = () => { setEarlier((e) => [...e, ...atBat]); setAtBat([]); };
  const resetAll = () => { setAtBat([]); setEarlier([]); };

  const probs = result?.probabilities;
  const ranked = probs ? [...CLASSES].sort((a, b) => probs[b] - probs[a]) : CLASSES;
  const top = probs ? ranked[0] : null;

  return (
    <div className="pitch-demo card">
      <div className="pd-grid">
        {/* ── Inputs ── */}
        <div className="pd-controls">
          <div className="pd-two">
            <Field label="Pitcher">
              <select value={pitcherId} onChange={(e) => changePitcher(Number(e.target.value))}>
                {PITCHERS.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.throws}HP)</option>)}
              </select>
            </Field>
            <Field label="Batter">
              <select value={batterId} onChange={(e) => setBatterId(Number(e.target.value))}>
                {BATTERS.map((b) => <option key={b.id} value={b.id}>{b.name} (bats {b.bats})</option>)}
              </select>
            </Field>
          </div>

          <div className="pd-row">
            <Field label="Inning">
              <div className="pd-inline">
                <select value={inning} onChange={(e) => setInning(Number(e.target.value))} aria-label="Inning">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => <option key={i} value={i}>{i}</option>)}
                </select>
                <Seg label="Half inning" value={isTop} onChange={setIsTop}
                  options={[{ value: true, label: "Top" }, { value: false, label: "Bot" }]} />
              </div>
            </Field>
            <Field label="Outs">
              <Seg label="Outs" value={outs} onChange={setOuts}
                options={[0, 1, 2].map((o) => ({ value: o, label: String(o) }))} />
            </Field>
            <Field label="Runners">
              <div className="pd-seg" role="group" aria-label="Runners on base">
                {[["on_1b", "1B"], ["on_2b", "2B"], ["on_3b", "3B"]].map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={bases[k]} className={bases[k] ? "is-on" : ""}
                    onClick={() => setBases((b) => ({ ...b, [k]: !b[k] }))}>{l}</button>
                ))}
              </div>
            </Field>
          </div>

          <div className="pd-row">
            <Field label={`Batting team ${scoreDiff > 0 ? "leads" : scoreDiff < 0 ? "trails" : "is tied"}${scoreDiff ? ` by ${Math.abs(scoreDiff)}` : ""}`}>
              <input type="range" min={-5} max={5} value={scoreDiff} onChange={(e) => setScoreDiff(Number(e.target.value))} aria-label="Score difference" />
            </Field>
            <Field label={`Pitches already thrown: ${priorCount + earlier.length + atBat.length}`}>
              <input type="range" min={0} max={110} value={priorCount} onChange={(e) => setPriorCount(Number(e.target.value))} aria-label="Pitches thrown earlier in the game" />
            </Field>
          </div>

          {/* ── At-bat log ── */}
          <div className="pd-atbat">
            <div className="pd-atbat__head">
              <span className="label">This at-bat</span>
              <span className="pd-count" aria-live="polite">{Math.min(balls, 4)}–{Math.min(strikes, 3)}</span>
            </div>
            {atBat.length > 0 && (
              <ol className="pd-log">
                {atBat.map((p, i) => (
                  <li key={i}><span>{p.pitch_type}</span> {p.speed.toFixed(0)} mph · {RESULT_LABEL[p.description]}</li>
                ))}
              </ol>
            )}
            {over ? (
              <div className="pd-over">
                <p className="meta" style={{ margin: 0 }}>{balls >= 4 ? "Walk." : "Strikeout."} The at-bat is over.</p>
                <button type="button" className="btn btn-outline btn-mono" onClick={nextAtBat}>Next at-bat</button>
              </div>
            ) : (
              <>
                <p className="meta" style={{ margin: "14px 0 8px" }}>Log the pitch he threw, then see what the model expects next.</p>
                <div className="pd-seg pd-seg--wrap" role="group" aria-label="Pitch type thrown">
                  {arsenal.map((c) => (
                    <button key={c} type="button" aria-pressed={(pickType ?? arsenal[0]) === c}
                      className={(pickType ?? arsenal[0]) === c ? "is-on" : ""} onClick={() => setPickType(c)}>
                      {NAMES[c]} <small>{pitcher.speed[c].toFixed(0)}</small>
                    </button>
                  ))}
                </div>
                <div className="pd-results">
                  {RESULTS.map((r) => (
                    <button key={r.key} type="button" className="btn btn-outline btn-mono" onClick={() => addPitch(r.key)}>{r.label}</button>
                  ))}
                </div>
              </>
            )}
            {(atBat.length > 0 || earlier.length > 0) && (
              <div className="pd-undo">
                {atBat.length > 0 && <button type="button" onClick={() => setAtBat((a) => a.slice(0, -1))}>Undo last pitch</button>}
                <button type="button" onClick={resetAll}>Clear game</button>
              </div>
            )}
          </div>
        </div>

        {/* ── Output ── */}
        <div className="pd-output" aria-live="polite">
          <span className="label">Next pitch</span>
          {over ? (
            <p className="pd-pick pd-pick--muted">Start the next at-bat</p>
          ) : (
            <p className="pd-pick">
              {top ? NAMES[top] : "…"}
              {top && <span>{Math.round(probs[top] * 100)}%</span>}
            </p>
          )}
          <ul className="pd-bars">
            {ranked.map((c) => {
              const p = probs?.[c] ?? 0;
              const mix = pitcher.counts[c] / seasonTotal;
              return (
                <li key={c} className={c === top && !over ? "is-top" : ""}>
                  <span className="pd-bars__name">{SHORT[c]}</span>
                  <span className="pd-bars__track">
                    <span className="pd-bars__fill" style={{ width: `${p * 100}%` }} />
                    {mix > 0.005 && <span className="pd-bars__mix" style={{ left: `${mix * 100}%` }} title={`His 2026 mix: ${Math.round(mix * 100)}%`} />}
                  </span>
                  <span className="pd-bars__val">{probs ? `${Math.round(p * 100)}%` : ""}</span>
                </li>
              );
            })}
          </ul>
          <p className="meta pd-legend"><span className="pd-key" /> his 2026 pitch mix</p>
          <p className="meta pd-status">
            {status === "slow" && "Waking the server (first request takes about 3 seconds)…"}
            {status === "busy" && "The API allows about one request a second. Retrying…"}
            {status === "error" && "The model could not be reached. Try again in a moment."}
            {(status === "idle" || status === "loading") && ms != null && `Answered by AWS Lambda in ${ms} ms.`}
          </p>
        </div>
      </div>
      <p className="meta pd-foot">
        Velocities are each pitcher's 2026 averages and locations are rough, since the demo only records the result of each pitch.
        Season pitch mixes are full 2026 totals. The model was trained on 2025 and tested on the second half of 2026.
      </p>
    </div>
  );
};

export default PitchDemo;
