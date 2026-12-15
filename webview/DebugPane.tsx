import { DEFAULT_NAVIGATION_SETTINGS, type NavigationSettings } from '../src/debugNavigation';
import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ModelPicker, type ModelPickerProps } from './ModelPicker';
import { DEFAULT_DEBUG_INSTRUCTIONS, type DebugViewState } from '../src/debugModel';
import './debug.css';
export function DebugPane({
  state,
  post,
  onClose,
  picker,
  nodes,
  selected,
}: {
  state: DebugViewState;
  post: (message: unknown) => void;
  onClose: () => void;
  picker: ModelPickerProps;
  nodes: { id: string; label: string }[];
  selected: string[];
}) {
  const [limits, setLimits] = useState<NavigationSettings>(
    state.navigationSettings ?? { ...DEFAULT_NAVIGATION_SETTINGS },
  );
  useEffect(() => {
    if (state.navigationSettings) setLimits(state.navigationSettings);
  }, [state.navigationSettings]);
  const [instructions, setInstructions] = useState(
    state.instructions ?? DEFAULT_DEBUG_INSTRUCTIONS,
  );
  useEffect(() => {
    if (typeof state.instructions === 'string') setInstructions(state.instructions);
  }, [state.instructions]);
  const [draft, setDraft] = useState(''),
    [expression, setExpression] = useState(''),
    [node, setNode] = useState(selected[0] ?? nodes[0]?.id ?? '');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    post({ type: 'debugReady' });
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [state.messages.length]);
  useEffect(() => {
    if (selected[0]) setNode(selected[0]);
  }, [selected.join(',')]);
  const active = ['starting', 'running', 'stopped'].includes(state.status);
  function send(type: 'debugPrepare' | 'debugChat') {
    if (!draft.trim() || state.busy) return;
    post({
      type,
      message: draft.trim(),
      navigationSettings: limits,
      ...(type === 'debugPrepare' ? { instructions } : {}),
    });
    setDraft('');
  }
  return (
    <aside className="chatPanel debuggerPane" aria-label="Vibe-assisted debugging">
      <div className="chatHeading">
        <div>
          <span className="eyebrow">FOLLOW THE LIVE COMPUTATION</span>
          <h2>Debug your architecture</h2>
        </div>
        <button onClick={onClose} aria-label="Hide debugger">
          ×
        </button>
      </div>
      <details className="debugInstructions">
        <summary>Instructions · mock by default</summary>
        <label htmlFor="debugInstructions">Debug instructions</label>
        <textarea
          id="debugInstructions"
          maxLength={12000}
          value={instructions}
          disabled={state.busy || ['starting', 'running', 'stopped'].includes(state.status)}
          onChange={(e) => setInstructions(e.target.value)}
          onBlur={() => post({ type: 'debugInstructions', instructions })}
        />
        <button
          type="button"
          disabled={state.busy || active}
          onClick={() => {
            setInstructions(DEFAULT_DEBUG_INSTRUCTIONS);
            post({ type: 'debugInstructions', instructions: DEFAULT_DEBUG_INSTRUCTIONS });
          }}
        >
          Reset defaults
        </button>
        <small>
          Customize real vs synthetic inputs, trained vs untrained weights, and which dependencies
          to mock. Applied when preparing a scenario.
        </small>
      </details>
      <div className="savedScenarios">
        <label>
          Saved scenarios
          <select
            aria-label="Saved debugging scenarios"
            disabled={state.busy || active}
            value={state.scenarioId ?? ''}
            onChange={(e) => {
              if (e.target.value) post({ type: 'debugLoadScenario', id: e.target.value });
            }}
          >
            <option value="">Choose a scenario…</option>
            {state.scenarios?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {state.scenarioName && (
          <div>
            <strong>{state.scenarioName}</strong>{' '}
            <button disabled={state.busy} onClick={() => post({ type: 'debugRenameScenario' })}>
              Rename
            </button>
          </div>
        )}
      </div>
      {state.navigation && (
        <div className="navigationProgress" role="status">
          {state.navigation.kind === 'escapeLoop'
            ? 'Escaping loop'
            : state.navigation.kind === 'leap'
              ? 'Leaping'
              : 'Navigating'}{' '}
          · {state.navigation.stops} stops checked
          {state.navigation.cycleNodes.length > 0
            ? ' · ' +
              state.navigation.cycleNodes
                .map((id) => nodes.find((n) => n.id === id)?.label ?? id)
                .join(' ↔ ')
            : ''}
        </div>
      )}
      {!state.navigation && state.navigationResult && (
        <div className="navigationResult" role="status">
          {state.navigationResult.message}
        </div>
      )}
      {state.scenarioId && (
        <div className="visualizationSuggestion">
          <button
            disabled={state.busy}
            onClick={() =>
              setDraft(
                'Visualize the attention matrix for the 4th Transformer layer. Inspect the code for the real attention weights and layer index; add a capture breakpoint if needed.',
              )
            }
          >
            ✧ Visualize a tensor…
          </button>
          <small>
            Ask for plots of live tensors, activations or attention. Sidecars are saved with this
            scenario.
          </small>
        </div>
      )}
      <details className="navigationSettings">
        <summary>
          Navigation limits
          {state.detectedLoop?.length ? ` · loop: ${state.detectedLoop.length} nodes` : ''}
        </summary>
        <label>
          Maximum loop length
          <input
            aria-label="Maximum loop length"
            type="number"
            min={1}
            max={64}
            disabled={state.busy}
            value={limits.maxLoopLength}
            onChange={(e) => setLimits({ ...limits, maxLoopLength: Number(e.target.value) })}
            onBlur={() => post({ type: 'debugNavigationSettings', settings: limits })}
          />
        </label>
        <label>
          Maximum skipped stops
          <input
            aria-label="Maximum skipped stops"
            type="number"
            min={1}
            max={100000}
            disabled={state.busy}
            value={limits.maxSkippedStops}
            onChange={(e) => setLimits({ ...limits, maxSkippedStops: Number(e.target.value) })}
            onBlur={() => post({ type: 'debugNavigationSettings', settings: limits })}
          />
        </label>
        <label>
          Time limit (seconds)
          <input
            aria-label="Navigation time limit in seconds"
            type="number"
            min={1}
            max={600}
            disabled={state.busy}
            value={limits.timeoutMs / 1000}
            onChange={(e) => setLimits({ ...limits, timeoutMs: Number(e.target.value) * 1000 })}
            onBlur={() => post({ type: 'debugNavigationSettings', settings: limits })}
          />
        </label>
        {!!state.detectedLoop?.length && (
          <p>
            Detected loop:{' '}
            {state.detectedLoop
              .map((id) => nodes.find((n) => n.id === id)?.label ?? id)
              .join(' ↔ ')}
          </p>
        )}
        {!!state.trace?.length && (
          <p>
            Observed path:{' '}
            {state.trace
              .slice(-16)
              .map((ids) =>
                ids.map((id) => nodes.find((n) => n.id === id)?.label ?? id).join(' / '),
              )
              .join(' → ')}
          </p>
        )}
        <small>
          Leap and Escape loop skip only Neurologist module breakpoints. User breakpoints,
          exceptions and manual pauses stop navigation.
        </small>
      </details>
      {!!state.stack.length && (
        <label className="debugFrame">
          Stopped frame
          <select
            aria-label="Stopped frame"
            disabled={state.busy}
            value={state.frameId ?? ''}
            onChange={(e) => post({ type: 'debugFrame', frame: Number(e.target.value) })}
          >
            {state.stack.map((frame) => (
              <option key={frame.id} value={frame.id}>
                {frame.name} · {frame.source?.name ?? frame.source?.path?.split(/[\\/]/).at(-1)}:
                {frame.line}
              </option>
            ))}
          </select>
        </label>
      )}
      <details className="debugWatches">
        <summary>Graph watches ({state.watches.length})</summary>
        <label>
          Module
          <select aria-label="Watch module" value={node} onChange={(e) => setNode(e.target.value)}>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="Watch expression"
          placeholder="x.shape, hidden.dtype…"
          value={expression}
          onChange={(e) => setExpression(e.target.value)}
        />
        <button
          disabled={state.busy || !expression.trim() || !node}
          onClick={() => {
            post({
              type: 'debugWatch',
              watch: { id: 'watch-' + Date.now(), node, expression: expression.trim() },
            });
            setExpression('');
          }}
        >
          Add graph watch
        </button>
        {state.watches.map((w) => (
          <div className="debugWatchRow" key={w.id}>
            <code>{w.expression}</code>
            <span>
              {w.error ? 'Unavailable' : (w.value ?? 'Waiting for a stop')}
              {w.stale ? ' (stale)' : ''}
            </span>
            <button
              aria-label={'Remove watch ' + w.expression}
              onClick={() => post({ type: 'debugUnwatch', id: w.id })}
            >
              ×
            </button>
          </div>
        ))}
      </details>
      {!!state.diagnostics.length && (
        <details className="debugDiagnostics">
          <summary>Diagnostics ({state.diagnostics.length})</summary>
          {state.diagnostics.map((d, i) => (
            <p key={i}>{d}</p>
          ))}
        </details>
      )}
      <div className="transcript" role="log" aria-label="Debug conversation">
        {!state.messages.length && (
          <div className="chatEmpty">
            <h3>What should we run?</h3>
            <p>
              Describe the computation you want to debug. By default, use synthetic inputs,
              untrained weights and mocked external dependencies. Prepare creates an entry script
              for review and adds symbol-based execution anchors to YAML.
            </p>
            <button
              onClick={() =>
                setDraft(
                  'Prepare an inference scenario with this model’s configuration, synthetic inputs, untrained weights and mocked external dependencies. Stop as each module is invoked and watch the input/output shapes.',
                )
              }
            >
              Debug an inference pass ↗
            </button>
          </div>
        )}
        {state.messages.map((turn, i) => (
          <article key={i} className={'chatTurn ' + turn.role}>
            <div className="turnLabel">
              {turn.role === 'user'
                ? 'You'
                : turn.role === 'tool'
                  ? 'Debugger result'
                  : 'Neurologist'}
            </div>
            {turn.role === 'tool' ? (
              <details>
                <summary>Action and result</summary>
                <pre>{turn.content}</pre>
              </details>
            ) : (
              <ReactMarkdown
                skipHtml
                components={{ a: ({ children }) => <span>{children}</span>, img: () => null }}
              >
                {turn.content}
              </ReactMarkdown>
            )}
          </article>
        ))}
        <div ref={end} />
      </div>
      <form
        className="chatComposer"
        onSubmit={(event) => {
          event.preventDefault();
          send(active || state.scenarioId ? 'debugChat' : 'debugPrepare');
        }}
      >
        <label htmlFor="debugMessage">
          {active || state.scenarioId
            ? 'Ask the debugger'
            : state.messages.length
              ? 'Continue preparing the scenario'
              : 'Describe the debugging scenario'}
        </label>
        <textarea
          id="debugMessage"
          value={draft}
          maxLength={12000}
          disabled={state.busy}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            active
              ? 'Keep going until the first output, escape this loop, or watch x.shape…'
              : 'Run one inference pass with configs/model.yaml, synthetic inputs and untrained weights…'
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send(active || state.scenarioId ? 'debugChat' : 'debugPrepare');
            }
          }}
        />
        <ModelPicker {...picker} disabled={state.busy} />
        <div className="composerActions">
          <button
            type="button"
            disabled={state.busy || active || !draft.trim()}
            onClick={() => send('debugPrepare')}
          >
            {state.messages.length ? 'Continue preparation' : 'Prepare scenario'}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={state.busy || (!active && !state.scenarioId) || !draft.trim()}
          >
            Ask debugger →
          </button>
        </div>
        <small>
          Run executes project code. Debugger expressions run in the selected stopped frame. Watches
          appear on their module cards.
        </small>
      </form>
    </aside>
  );
}
