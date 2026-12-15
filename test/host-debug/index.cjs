const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const vscode = require('vscode');
exports.run = async () => {
  const extension = vscode.extensions.getExtension('neurologist.neurologist');
  await extension.activate();
  console.log('DEBUG HOST: activated');
  const { DebugController } = require(path.join(extension.extensionPath, 'dist/extension.js'));
  const folder = vscode.workspace.workspaceFolders[0],
    uri = vscode.Uri.joinPath(folder.uri, 'example.neuro');
  const document = await vscode.workspace.openTextDocument(uri),
    onDisk = await fs.readFile(uri.fsPath, 'utf8');
  await vscode.commands.executeCommand('vscode.openWith', uri, 'neurologist.graph');
  const diagramGroup = vscode.window.tabGroups.activeTabGroup;
  const stored = new Map(),
    storage = {
      get: (key, fallback) => stored.get(key) ?? fallback,
      update: async (key, value) => {
        stored.set(key, value);
      },
    };
  const model = vscode.Uri.joinPath(folder.uri, 'debug-model.js');
  await fs.writeFile(
    model.fsPath,
    'function encoder(x) {\n  const hidden = x.map(v => v * 2);\n  return hidden;\n}\nfunction activation(x) {\n  const activated = x.map(v => Math.max(0,v));\n  return activated;\n}\nfunction output(x) {\n  const result = x;\n  return result;\n}\nmodule.exports={encoder,activation,output};\n',
  );
  const symbols = vscode.languages.registerDocumentSymbolProvider(
    { language: 'javascript', scheme: 'file' },
    {
      provideDocumentSymbols: (doc) =>
        doc.uri.toString() === model.toString()
          ? ['encoder', 'activation', 'output'].map(
              (name, i) =>
                new vscode.DocumentSymbol(
                  name,
                  '',
                  vscode.SymbolKind.Function,
                  new vscode.Range(i * 4, 0, i * 4 + 3, 1),
                  new vscode.Range(i * 4, 9, i * 4, 9 + name.length),
                ),
            )
          : [],
    },
  );
  const node = process.env.NEUROLOGIST_TEST_NODE,
    mock = vscode.Uri.joinPath(folder.uri, 'mock-codex-debug');
  const plan = {
    name: 'Synthetic inference',
    reply: 'Prepared an inference scenario.',
    entry: {
      language: 'javascript',
      code: "const {encoder,activation,output}=require(process.cwd()+'/debug-model.js');\nlet x=[1,2];\nfor(let i=0;i<3;i++){x=encoder(x);x=activation(x);}\nconsole.log(output(x));\nsetInterval(()=>{},1000);\n",
      args: [],
    },
    anchors: [
      {
        node: 'projection',
        file: 'debug-model.js',
        symbol: 'encoder',
        kind: 'forward',
        statement: 'const hidden = x.map',
      },
      {
        node: 'activation',
        file: 'debug-model.js',
        symbol: 'activation',
        kind: 'forward',
        statement: 'const activated = x.map',
      },
      {
        node: 'output',
        file: 'debug-model.js',
        symbol: 'output',
        kind: 'forward',
        statement: 'const result = x',
      },
    ],
    watches: [{ id: 'shape', node: 'projection', expression: 'x.length' }],
    visualizations: [],
  };
  const visualizationSpec = {
    id: 'encoder-values',
    title: 'Encoder activations',
    node: 'projection',
    language: 'javascript',
    function: 'plot',
    context: [{ name: 'values', expression: 'hidden' }],
    condition: 'x[0] === 1',
    anchor: {
      node: 'projection',
      file: 'debug-model.js',
      symbol: 'encoder',
      kind: 'invocation',
      statement: 'return hidden',
    },
    code: `const fs=require('node:fs'),zlib=require('node:zlib');
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(name,data){const type=Buffer.from(name),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([type,data])));return Buffer.concat([size,type,data,crc]);}
exports.plot=(context,output)=>{if(context.values[0]!==2)throw Error('Expected actual hidden values');const header=Buffer.alloc(13);header.writeUInt32BE(1,0);header.writeUInt32BE(1,4);header[8]=8;header[9]=2;fs.writeFileSync(output,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(Buffer.from([0,context.values[0],0,0]))),chunk('IEND',Buffer.alloc(0))]));};`,
  };
  const visualizationAction = {
    reply: 'Revising the plot of the real encoder activations.',
    action: {
      command: 'visualize',
      node: '',
      expression: JSON.stringify({ ...visualizationSpec, title: 'Encoder activations (revised)' }),
      reference: 0,
      frame: 0,
    },
  };
  const watchAction = {
    reply: 'Adding a graph watch for the input length.',
    action: {
      command: 'watch',
      node: 'projection',
      expression: 'x.length',
      reference: 0,
      frame: 0,
    },
  };
  const predicateAction = {
    reply: 'Continuing until the encoder input reaches four.',
    action: {
      command: 'runUntil',
      node: 'projection',
      expression: 'x[0] >= 4',
      reference: 0,
      frame: 0,
    },
  };
  const outputAction = {
    reply: 'Navigating to the first mapped output module.',
    action: { command: 'runTo', node: 'output', expression: '', reference: 0, frame: 0 },
  };
  await fs.writeFile(
    mock.fsPath,
    `#!${node}
const fs=require("node:fs");const args=process.argv.slice(2);let prompt="";process.stdin.on("data",c=>prompt+=c);process.stdin.on("end",()=>{
 const schema=JSON.parse(fs.readFileSync(args[args.indexOf("--output-schema")+1],"utf8"));let result;
 if(schema.properties.entry){
   const plan=${JSON.stringify(plan)},visualization=${JSON.stringify(visualizationSpec)};
   if(prompt.endsWith("need-clarification"))result={...plan,reply:"Which checkpoint should I use?",entry:null,anchors:[],watches:[]};
   else if(prompt.endsWith("cause-failure"))result={...plan,visualizations:[{...visualization,anchor:{...visualization.anchor,file:"missing-file.js"}}]};
   else if(prompt.endsWith("prepare and visualize the encoder")){
     if(!prompt.includes("Preparation failed:"))process.exit(21);
     result={...plan,visualizations:[visualization]};
   }else result=plan;
 }
 else if(schema.properties.markdown){
   const marker="Debugging evidence:\\n", evidence=JSON.parse(prompt.slice(prompt.lastIndexOf(marker)+marker.length));
   if(evidence.status!=="terminated"||evidence.scenario.name!=="Renamed inference"||!evidence.observedPath.some(nodes=>nodes.includes("output")))process.exit(22);
   if(!evidence.watches.some(w=>w.expression==="x[0]"&&w.value==="4"&&w.stale)||!evidence.conversation.some(m=>m.role==="tool"))process.exit(23);
   if(!evidence.visualizations.some(v=>v.id==="encoder-values"&&v.available&&v.capturedAt&&v.stale)||prompt.includes("data:image/png;base64,"))process.exit(24);
   result={markdown:"# Debugging findings\\n\\nThe encoder input reached four during the synthetic run.",figures:[{id:"encoder-values",caption:"Encoder activations captured during the run."}]};
 }
 else{const marker="Action results for this request:\\n",tools=JSON.parse(prompt.slice(prompt.lastIndexOf(marker)+marker.length));const request=prompt.split("User request:\\n").at(-1).split("\\nAction results")[0];
 result=tools.some(tool=>JSON.parse(tool.result).reason==="user-stop")?{reply:"Incorrect retry that must be blocked by the controller",action:{command:"continue",node:"",expression:"",reference:0,frame:0}}:tools.length?{reply:"The requested debugger action completed.",action:null}:request.includes("visualize-encoder-test")?${JSON.stringify(visualizationAction)}:request.includes("navigate-predicate-test")?${JSON.stringify(predicateAction)}:request.includes("navigate-output-test")?${JSON.stringify(outputAction)}:${JSON.stringify(watchAction)};}
 fs.writeFileSync(args[args.indexOf("--output-last-message")+1],JSON.stringify(result));
});
`,
    { mode: 0o755 },
  );
  await vscode.workspace
    .getConfiguration('neurologist')
    .update('codexPath', mock.fsPath, vscode.ConfigurationTarget.Global);
  const tracing = vscode.debug.registerDebugAdapterTrackerFactory('*', {
    createDebugAdapterTracker: (s) => {
      console.log(
        'DEBUG HOST: adapter ' +
          s.type +
          ' parent=' +
          s.parentSession?.id +
          ' owner=' +
          s.configuration.neurologistOwner,
      );
      return {
        onDidSendMessage: (m) => {
          if (m.type === 'event' && ['stopped', 'continued', 'terminated'].includes(m.event))
            console.log(
              'DEBUG HOST: event ' + s.type + ' ' + m.event + ' ' + JSON.stringify(m.body),
            );
        },
      };
    },
  });
  const states = [],
    activities = [],
    output = vscode.window.createOutputChannel('Neurologist Debug Test');
  const controller = new DebugController(
    document,
    {
      get viewColumn() {
        return diagramGroup.viewColumn;
      },
      reveal: () => {
        void vscode.commands.executeCommand('vscode.openWith', uri, 'neurologist.graph', {
          viewColumn: diagramGroup.viewColumn,
          preserveFocus: true,
        });
      },
      webview: {
        postMessage: (message) => {
          if (message.type === 'debugState') states.push(JSON.parse(JSON.stringify(message.state)));
          if (message.type === 'activity') activities.push(message.activity);
          return Promise.resolve(true);
        },
      },
    },
    { selection: () => ({ model: '', effort: '' }) },
    output,
    storage,
  );
  const last = () => states.at(-1);
  const wait = async (predicate) => {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (predicate()) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('Debugger state timeout: ' + JSON.stringify(last()));
  };
  const userBreakpoint = new vscode.SourceBreakpoint(
    new vscode.Location(model, new vscode.Position(2, 0)),
  );
  vscode.debug.addBreakpoints([userBreakpoint]);
  let succeeded = false;
  try {
    console.log('DEBUG HOST: preparing');
    await controller.handle({ type: 'debugReady' });
    assert.match(last().instructions, /synthetic inputs/);
    await controller.handle({
      type: 'debugInstructions',
      instructions:
        'Use synthetic inputs and an untrained model; keep the encoder implementation real.',
    });
    assert.equal(stored.get('debugInstructions:' + uri.toString()), last().instructions);
    await controller.handle({ type: 'debugPrepare', message: 'need-clarification' });
    assert.equal(last().status, 'idle');
    assert.ok(last().messages.some((m) => m.content.includes('Which checkpoint')));
    assert.equal(document.getText(), onDisk);
    await controller.handle({ type: 'debugPrepare', message: 'cause-failure' });
    assert.ok(last().messages.some((m) => m.content.includes('Preparation failed:')));
    assert.equal(activities.filter((a) => a.id === 'validate').at(-1)?.state, 'error');
    assert.equal(document.getText(), onDisk);
    await controller.handle({ type: 'debugPrepare', message: 'prepare and visualize the encoder' });
    console.log('DEBUG HOST: prepared ' + JSON.stringify(last()));
    assert.equal(last().status, 'prepared');
    assert.equal(
      activities.filter((a) => a.id === 'validate').at(-1)?.state,
      'complete',
      'Preparation must finish its validation activity',
    );
    assert.ok(document.getText().includes('execution:'));
    assert.equal(document.isDirty, true);
    assert.equal(
      await fs.readFile(uri.fsPath, 'utf8'),
      onDisk,
      'Preparing metadata must not save the YAML',
    );
    const firstScenario = last().scenarioId,
      firstEntry = last().entry;
    assert.equal(last().visualizations.length, 1);
    const preparedSidecar = last().visualizations[0];
    assert.equal(preparedSidecar.image, undefined, 'Preparation must wait for runtime values');
    assert.equal(
      await fs.readFile(path.join(folder.uri.fsPath, preparedSidecar.file), 'utf8'),
      visualizationSpec.code,
    );
    assert.ok(
      last().messages.some((m) => m.content.includes('Images appear at matching debugger stops.')),
    );
    assert.equal(last().scenarioName, 'Synthetic inference');
    assert.equal(last().scenarios.length, 1);
    await controller.handle({ type: 'debugPrepare', message: 'another-inference' });
    assert.equal(last().scenarioName, 'Synthetic inference (2)');
    assert.notEqual(last().entry, firstEntry);
    assert.equal(last().visualizations.length, 0);
    await controller.handle({ type: 'debugLoadScenario', id: firstScenario });
    assert.equal(last().entry, firstEntry);
    assert.equal(last().scenarioId, firstScenario);
    assert.equal(last().status, 'prepared');
    const metadata = JSON.parse(
      await fs.readFile(
        path.join(folder.uri.fsPath, '.neurologist/debug', firstScenario + '.scenario.json'),
        'utf8',
      ),
    );
    assert.equal(metadata.visualizations[0].file, preparedSidecar.file);
    assert.deepEqual(metadata.visualizations[0].anchor, visualizationSpec.anchor);
    metadata.name = 'Renamed inference';
    await fs.writeFile(
      path.join(folder.uri.fsPath, '.neurologist/debug', firstScenario + '.scenario.json'),
      JSON.stringify(metadata),
    );
    await controller.loadScenario(firstScenario);
    assert.equal(last().scenarioName, 'Renamed inference');
    await controller.handle({ type: 'debugPrepare', message: '' });
    assert.equal(last().busy, false);
    const sourceDoc = await vscode.workspace.openTextDocument(model),
      dirtyEdit = new vscode.WorkspaceEdit();
    dirtyEdit.insert(
      model,
      sourceDoc.positionAt(sourceDoc.getText().length),
      '// unsaved source test\n',
    );
    await vscode.workspace.applyEdit(dirtyEdit);
    await controller.handle({ type: 'debugRun' });
    assert.equal(last().status, 'prepared');
    assert.ok(last().diagnostics.some((d) => d.includes('before running the debugger')));
    await sourceDoc.save();
    const entryGroup = vscode.window.tabGroups.all.find((group) =>
      group.tabs.some(
        (tab) =>
          tab.input instanceof vscode.TabInputText && tab.input.uri.path.endsWith(last().entry),
      ),
    );
    assert.ok(entryGroup && entryGroup !== diagramGroup);
    const groupCount = vscode.window.tabGroups.all.length;
    await vscode.commands.executeCommand(
      'vscode.openWith',
      uri,
      'neurologist.graph',
      diagramGroup.viewColumn,
    );
    console.log('DEBUG HOST: launching');
    await controller.handle({ type: 'debugRun' });
    console.log('DEBUG HOST: launched ' + JSON.stringify(last()));
    await wait(() => last()?.status === 'stopped' && !last()?.busy && last()?.stack.length);
    if (!last().activeNodes.includes('projection'))
      await controller.handle({ type: 'debugCommand', command: 'leap' });
    await wait(
      () => last()?.activeNodes.includes('projection') && last()?.watches[0]?.value === '2',
    );
    const isGraphVisible = () =>
      diagramGroup.activeTab?.input instanceof vscode.TabInputCustom &&
      diagramGroup.activeTab.input.viewType === 'neurologist.graph';
    const sourcePath = last().stack[0].source.path;
    await wait(
      () =>
        isGraphVisible() &&
        entryGroup.activeTab?.input instanceof vscode.TabInputText &&
        entryGroup.activeTab.input.uri.fsPath === sourcePath,
    );
    assert.equal(
      vscode.window.tabGroups.all.length,
      groupCount,
      'Breakpoints must reuse the entry-script group',
    );
    // Reproduce a late debugger source reveal in the graph group.
    await vscode.window.showTextDocument(
      await vscode.workspace.openTextDocument(vscode.Uri.file(sourcePath)),
      { viewColumn: diagramGroup.viewColumn, preview: true },
    );
    await wait(
      () =>
        isGraphVisible() &&
        !diagramGroup.tabs.some(
          (tab) => tab.input instanceof vscode.TabInputText && tab.input.uri.fsPath === sourcePath,
        ),
    );
    assert.equal(vscode.window.tabGroups.all.length, groupCount);
    await vscode.commands.executeCommand(
      'vscode.openWith',
      uri,
      'neurologist.graph',
      diagramGroup.viewColumn,
    );

    await controller.handle({
      type: 'debugWatch',
      watch: { id: 'live', node: 'projection', expression: 'x[0]' },
    });
    assert.equal(last().watches.find((w) => w.id === 'live').value, '1');
    await controller.handle({
      type: 'debugChat',
      message: 'Add a watch for x.length on projection and explain it.',
    });
    assert.ok(
      last().watches.some((w) => w.id.startsWith('chat-watch-') && w.value === '2'),
      'Chat should execute watch action against the real paused process',
    );
    assert.ok(last().messages.some((m) => m.role === 'tool'));
    assert.equal(last().visualizations.length, 1);
    assert.equal(
      last().visualizations[0].image,
      undefined,
      'Capture must wait until the temporary is computed',
    );
    await controller.handle({ type: 'debugCommand', command: 'leap' });
    assert.equal(
      last().navigationResult.reason,
      'user-stop',
      'Leap must preserve the explicit user breakpoint',
    );
    assert.ok(
      last().visualizations[0].image?.startsWith('data:image/png;base64,'),
      'Sidecar must capture a PNG using the real stopped temporary',
    );
    assert.equal(last().visualizations[0].stale, false);
    await controller.handle({
      type: 'debugChat',
      message: 'visualize-encoder-test: revise the title of the encoder activations plot.',
    });
    assert.equal(last().visualizations.length, 1);
    assert.equal(last().visualizations[0].file, preparedSidecar.file);
    assert.equal(last().visualizations[0].title, 'Encoder activations (revised)');
    assert.ok(last().visualizations[0].image?.startsWith('data:image/png;base64,'));
    await controller.handle({
      type: 'debugChat',
      message: 'navigate-output-test: keep going until the first output.',
    });
    assert.equal(
      last().navigationResult.reason,
      'user-stop',
      'Chat navigation must stop at a user breakpoint and never ask the model to retry it',
    );
    assert.deepEqual(last().activeNodes, ['projection']);
    vscode.debug.removeBreakpoints([userBreakpoint]);
    await controller.handle({
      type: 'debugChat',
      message: 'navigate-predicate-test: keep going until the encoder input is at least 4.',
    });
    assert.equal(last().navigationResult.reason, 'target');
    assert.equal(last().watches.find((w) => w.id === 'live').value, '4');
    assert.deepEqual([...last().detectedLoop].sort(), ['activation', 'projection']);
    await controller.handle({ type: 'debugCommand', command: 'escapeLoop' });
    assert.equal(last().navigationResult.reason, 'escaped');
    assert.deepEqual(last().activeNodes, ['output']);
    await controller.handle({
      type: 'debugChat',
      message: 'navigate-output-test: keep going until you get the first output.',
    });
    assert.equal(last().navigationResult.reason, 'target');
    assert.deepEqual(last().activeNodes, ['output']);
    vscode.debug.addBreakpoints([userBreakpoint]);
    await controller.handle({ type: 'debugCommand', command: 'next' });
    await wait(() => last()?.status === 'stopped' && !last()?.busy);
    await wait(() => isGraphVisible());
    assert.equal(vscode.window.tabGroups.all.length, groupCount);
    assert.equal(
      await fs.readFile(uri.fsPath, 'utf8'),
      onDisk,
      'Launching must not autosave the source diagram',
    );
    const navigating = controller.handle({ type: 'debugCommand', command: 'leap' });
    await wait(() => last()?.status === 'running' && last()?.navigation?.kind === 'leap');
    await controller.handle({ type: 'debugCancelNavigation' });
    await navigating;
    assert.equal(last().navigationResult.reason, 'cancelled');
    assert.equal(
      last().status,
      'stopped',
      'Cancel must pause a target with no upcoming module breakpoint',
    );
    await controller.handle({ type: 'debugStop' });
    await wait(() => last()?.status === 'terminated');
    const capture = last().visualizations[0].image;
    await controller.handle({ type: 'debugReport' });
    const report = vscode.window.activeTextEditor?.document;
    assert.ok(
      report?.uri.path.endsWith('/debug-report.md'),
      'Report action must open the saved Markdown artifact',
    );
    assert.match(report.getText(), /^# Debugging findings/);
    assert.match(report.getText(), /encoder input reached four/);
    assert.match(report.getText(), /!\[Encoder activations \(revised\)\]\(\.\/figure-1\.png\)/);
    assert.match(report.getText(), /at an earlier stop/);
    assert.deepEqual(
      await fs.readFile(path.join(path.dirname(report.uri.fsPath), 'figure-1.png')),
      Buffer.from(capture.split(',')[1], 'base64'),
    );
    assert.equal(last().status, 'terminated', 'Reporting must preserve debugger state');
    assert.ok(
      vscode.debug.breakpoints.some((bp) => bp.id === userBreakpoint.id),
      'User breakpoint must survive cleanup',
    );
    assert.equal(vscode.debug.breakpoints.length, 1, 'Owned breakpoints must be removed');
    controller.dispose();
    const restoredStates = [],
      restored = new DebugController(
        document,
        {
          get viewColumn() {
            return diagramGroup.viewColumn;
          },
          reveal: () => {},
          webview: {
            postMessage: (message) => {
              if (message.type === 'debugState')
                restoredStates.push(JSON.parse(JSON.stringify(message.state)));
              return Promise.resolve(true);
            },
          },
        },
        { selection: () => ({ model: '', effort: '' }) },
        output,
        storage,
      );
    try {
      await restored.handle({ type: 'debugReady' });
      assert.equal(restoredStates.at(-1).scenarios.length, 2);
      await restored.loadScenario(firstScenario);
      assert.equal(restoredStates.at(-1).scenarioName, 'Renamed inference');
      assert.ok(restoredStates.at(-1).watches.some((w) => w.id === 'live'));
      assert.equal(restoredStates.at(-1).entry, firstEntry);
      assert.equal(restoredStates.at(-1).visualizations[0].title, 'Encoder activations (revised)');
      assert.equal(restoredStates.at(-1).visualizations[0].image, undefined);
      const other = restoredStates.at(-1).scenarios.find((s) => s.id !== firstScenario);
      await restored.loadScenario(other.id);
      assert.equal(
        restoredStates.at(-1).visualizations.length,
        0,
        'Sidecars belong only to their originating scenario',
      );
    } finally {
      restored.dispose();
    }
    succeeded = true;
  } finally {
    await document.save();
    controller.dispose();
    tracing.dispose();
    symbols.dispose();
    output.dispose();
    vscode.debug.removeBreakpoints([userBreakpoint]);
    await vscode.workspace
      .getConfiguration('neurologist')
      .update('codexPath', undefined, vscode.ConfigurationTarget.Global);
  }
  if (succeeded)
    console.log(
      'HOST SMOKE PASSED: real Node debugger launch, generated entry, symbol-resolved breakpoint, stopped module highlight, live watches and chat tool loop, stepping, source autosave suppression, entry-group source routing with graph restoration, Leap/protected user stops, observed-loop escape, chat target/predicate navigation, interruption with no further module breakpoint, customized instructions, named scenario persistence/duplicate suffixes/reloading in a fresh controller, prebuilt sidecar capture of a real temporary, live revision, scenario isolation, a Markdown report with an original PNG, and owned breakpoint cleanup (mock Codex only).',
    );
};
