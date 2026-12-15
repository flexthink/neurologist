# Neurologist Demo Mode

Implement interactive, step-by-step walkthroughs of existing diagrams. Each diagram may have multiple independent demos.

## Data model and authoring

- Store each demo as metadata and an ordered list of operations, using declarative YAML or JSON. Do not store a complete diagram snapshot per step.
- Associate each demo with its source diagram. Definitions must be easy to author manually or generate programmatically.
- Each step contains ordered `operations` and an optional `duration` in milliseconds. Use a sensible default duration when omitted.

## Operations and effect lifetime

| Operation | Behavior | Lifetime |
| --- | --- | --- |
| `focus` | Pan/zoom to a node, edge, or group. | Transient |
| `point` | Show an anchored pointer or arrow. | Transient |
| `explain` | Show an anchored text callout. | Transient |
| `highlight` | Emphasize specified nodes or edges. | Transient |
| `dim` | Reduce the prominence of specified nodes or edges. | Transient |
| `add` | Temporarily add nodes or edges to the working graph. | Persistent within the demo |
| `remove` | Temporarily remove nodes or edges from the working graph. | Persistent within the demo |

Persistent effects carry into later steps until removed or superseded. “Persistent” never means saved to the source diagram. Transient presentation effects reset or are replaced on each step; they must not accumulate unintentionally. Resolve focus from the current step rather than retaining a previous step's focus effect. Anchor pointers and callouts to element IDs so they follow pan, zoom, and layout changes.

## Deterministic state and navigation

Keep three states separate:

1. **Original diagram:** Immutable source state captured on entering Demo Mode.
2. **Working graph:** Isolated temporary graph derived from persistent operations.
3. **Presentation:** Transient effects for the selected step.

For step `t`, replay persistent operations from the original graph through step `t`, in definition order, then derive that step's transient presentation. Support Back, Forward, and direct step selection through the same state computation. Do not depend on manually reversing operations. Optional cached intermediate states must produce identical results to replay from the beginning. Navigation history must never affect the result.

## Playback

- Provide Back, Forward, Play/Pause, and a current-step/total-step indicator; direct step selection is optional in the initial UI.
- Autoplay respects each step's duration and stops at the end. Keep manual navigation available during autoplay.
- Treat step display duration separately from transition animation duration. Use smooth transitions where useful without requiring continuous animation.

## Source protection — mandatory invariant

Demo Mode must never mutate the original diagram object, underlying editor state, or source file. All structural and presentation changes operate only on isolated demo state.

Playback, navigation, and exit must never trigger saving or autosaving of temporary demo changes to the original diagram. Saving a demo definition must not serialize its working graph into the source diagram. Exiting Demo Mode discards temporary state and restores the exact pre-demo diagram, including nodes, edges, and other properties. Preserve any pre-existing unsaved editor changes.

## Example definition

The associated source diagram contains `input`, `encoder`, and `input_to_encoder`. Added nodes and edges use the existing diagram element schema.

```yaml
name: Inference Walkthrough
description: Explain data flow through the model
steps:
  - duration: 2000
    operations:
      - type: focus
        target: input
      - type: highlight
        nodes: [input]
      - type: explain
        target: input
        text: The input waveform enters the model.
  - duration: 3000
    operations:
      - type: add
        nodes:
          - id: latent
            label: Latent representation
      - type: highlight
        nodes: [encoder, latent]
        edges: [input_to_encoder]
      - type: point
        target: encoder
      - type: dim
        nodes: [input]
  - operations:
      - type: remove
        nodes: [latent]
      - type: explain
        target: encoder
        text: The temporary representation has been removed.
```

## Implementation and acceptance

Keep the demo engine separate from the editor. Parse and validate definitions, resolve element references, compute any requested step, render presentation effects, and manage playback. Handle invalid or missing references gracefully with useful diagnostics. Keep operation handling extensible. Reuse existing rendering infrastructure, including React Flow where applicable; avoid a heavyweight animation framework unless necessary.

Implement definitions and validation first, followed by isolated state, deterministic navigation, presentation operations, temporary structural operations, and autoplay/transitions.

Verify that:

- Multiple demos on one diagram remain independent.
- Forward, Back, and direct selection produce identical state for the same step, including an add → highlight → remove → Back sequence.
- Structural effects persist across steps while transient effects reset.
- Autoplay honors durations, pauses correctly, and preserves manual navigation.
- Playing, navigating, switching demos, and exiting leave the original diagram and file unchanged and never autosave temporary effects.
