import { ModelPicker, type ModelPickerProps } from './ModelPicker';
import ReactMarkdown from 'react-markdown';
import React, { useEffect, useRef } from 'react';
import type { ChatMode, ChatTurn } from '../src/chat';
import type { SourceLink } from '../src/model';
export const demoRequest =
  'Create a step-by-step demo for this architecture. Add it to demos without changing the original nodes, edges, or existing demos. Explain the main data flow with focus, highlights, pointers, and short anchored callouts. Use sensible step durations and actual element IDs. Keep the walkthrough concise.';
interface Props {
  modelPicker: ModelPickerProps;
  messages: ChatTurn[];
  mode: ChatMode;
  onMode: (mode: ChatMode) => void;
  draft: string;
  onDraft: (draft: string) => void;
  busy: boolean;
  disabled: boolean;
  selection: string[];
  onSend: () => void;
  onSource: (source: SourceLink) => void;
  onClear: () => void;
  onClose: () => void;
}
const modes: Record<
  ChatMode,
  {
    name: string;
    aria: string;
    hint: string;
    label: string;
    placeholder: string;
    submit: string;
    suggestions: string[];
  }
> = {
  explain: {
    name: 'Explain',
    aria: 'Explain architecture',
    hint: 'Ask about shapes, layers, or configuration. Follow the evidence into code.',
    label: 'Ask Neurologist',
    placeholder: 'Why is the hidden dimension 256?',
    submit: 'Ask →',
    suggestions: [
      'Walk me through the tensor shapes',
      'How does HyperPyYAML configure this model?',
      'Explain the residual connections',
    ],
  },
  revise: {
    name: 'Revise',
    aria: 'Revise diagram',
    hint: 'Describe a change to the diagram. Revisions apply to YAML and support VS Code Undo.',
    label: 'Describe your diagram revision',
    placeholder: 'Expand the encoder and show the skip connections…',
    submit: 'Revise →',
    suggestions: [
      'Create a step-by-step demo of this architecture',
      'Group repeated blocks to simplify this view',
      'Show input and output tensor shapes',
      'Add the missing configuration links',
    ],
  },
  regenerate: {
    name: 'Regenerate',
    aria: 'Regenerate diagram',
    hint: 'Re-analyze the current code and configuration to rebuild this diagram. Add your guidance below.',
    label: 'Regeneration instructions',
    placeholder: 'Re-read the HyperPyYAML model definitions and rebuild the encoder diagram…',
    submit: 'Regenerate →',
    suggestions: [
      'Regenerate from the latest source and configuration, keeping the existing Instructions',
      'Rebuild this model using its HyperPyYAML definitions',
      'Re-analyze this architecture and restore all data-flow connections',
    ],
  },
};
export function Chat(props: Props) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [props.messages.length]);
  const mode = modes[props.mode];
  return (
    <aside className="chatPanel" aria-label="Architecture chat">
      <div className="chatHeading">
        <div>
          <span className="eyebrow">A SECOND PAIR OF NEURONS</span>
          <h2>Talk to your architecture</h2>
        </div>
        <button aria-label="Hide chat" title="Hide chat" onClick={props.onClose}>
          ×
        </button>
      </div>
      <div className="chatModes" role="group" aria-label="Chat mode">
        {(Object.keys(modes) as ChatMode[]).map((key) => (
          <button
            key={key}
            aria-label={modes[key].aria}
            aria-pressed={props.mode === key}
            onClick={() => props.onMode(key)}
            disabled={props.busy}
          >
            {modes[key].name}
          </button>
        ))}
      </div>
      <p className="modeHint">{mode.hint}</p>
      <div className="transcript" role="log" aria-label="Conversation">
        {!props.messages.length && (
          <div className="chatEmpty">
            <div className="chatSpark">✧</div>
            <h3>Where shall we connect the dots?</h3>
            <p>
              {props.mode === 'regenerate'
                ? 'Rebuild the model from its latest code and configuration, with any guidance you provide.'
                : 'Select a layer for context, or start with a question about the whole model.'}
            </p>
            <div className="suggestions">
              {mode.suggestions.map((text) => (
                <button key={text} onClick={() => props.onDraft(text)}>
                  {text} ↗
                </button>
              ))}
            </div>
          </div>
        )}
        {props.messages.map((turn, index) => (
          <article className={`chatTurn ${turn.role}`} key={index}>
            <div className="turnLabel">
              {turn.role === 'user' ? 'You' : 'Neurologist'}
              {turn.mode && (
                <span>
                  {turn.mode === 'regenerate'
                    ? 'regeneration'
                    : turn.mode === 'revise'
                      ? 'diagram revision'
                      : 'explanation'}
                </span>
              )}
              {turn.revised && (
                <span className="revisedBadge">
                  {turn.mode === 'regenerate' ? '✓ Diagram regenerated' : '✓ Diagram updated'}
                </span>
              )}
            </div>
            <div className="turnText">
              <ReactMarkdown
                skipHtml
                components={{ a: ({ children }) => <span>{children}</span>, img: () => null }}
              >
                {turn.content}
              </ReactMarkdown>
            </div>
            {!!turn.sources?.length && (
              <div className="chatSources">
                {turn.sources.map((source, i) => (
                  <button key={i} title={source.file} onClick={() => props.onSource(source)}>
                    {source.symbol} ↗<small>{source.file}</small>
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
        {props.busy && (
          <p className="chatWorking" role="status">
            <span className="pulse">✦</span>{' '}
            {props.mode === 'regenerate' ? 'Rebuilding from source…' : 'Connecting the dots…'}
          </p>
        )}
        <div ref={end} />
      </div>
      <form
        className="chatComposer"
        onSubmit={(event) => {
          event.preventDefault();
          props.onSend();
        }}
      >
        {!!props.selection.length && (
          <div className="selectionContext">⌖ Context: {props.selection.join(', ')}</div>
        )}
        <label htmlFor="chatMessage">{mode.label}</label>
        <textarea
          id="chatMessage"
          maxLength={12000}
          value={props.draft}
          onChange={(event) => props.onDraft(event.target.value)}
          disabled={props.busy || props.disabled}
          placeholder={mode.placeholder}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              props.onSend();
            }
          }}
        />
        <ModelPicker {...props.modelPicker} disabled={props.busy} />
        <div className="composerActions">
          <button
            type="button"
            onClick={props.onClear}
            disabled={props.busy || !props.messages.length}
          >
            Clear chat
          </button>
          <button
            className="primary"
            type="submit"
            disabled={props.busy || props.disabled || !props.draft.trim()}
          >
            {mode.submit}
          </button>
        </div>
        <small>⌘ / Ctrl + Enter to send · Conversation saved in this workspace</small>
      </form>
    </aside>
  );
}
