// The separate plot window. It only ever talks to the main window, through here.
const FLUSH_TIMEOUT = 1500;

const isText = (value, limit = 80) => typeof value === 'string' && value.length > 0 && value.length <= limit;

function createPlotHost({ ipcMain, BrowserWindow, getMainWindow, validateFlow, windowOptions, load }) {
  let plot = null, ready = false, closing = null, requests = 0;
  const waiting = new Map();

  const toMain = message => {
    const main = getMainWindow();
    if (main && !main.isDestroyed()) main.webContents.send('plot:message', message);
  };
  const toPlot = message => { if (plot && !plot.isDestroyed()) plot.webContents.send('plot:message', message); };
  const status = () => toMain({ type: 'status', open: !!plot });

  // Resolves after the plot window has sent everything it was still holding.
  function flush(hold) {
    if (!plot || !ready) return Promise.resolve();
    const id = ++requests;
    return new Promise(resolve => {
      const timer = setTimeout(done, FLUSH_TIMEOUT);
      function done() { clearTimeout(timer); waiting.delete(id); resolve(); }
      waiting.set(id, done);
      toPlot({ type: 'flush', id, hold });
    });
  }

  function close() {
    if (!plot) return Promise.resolve();
    const target = plot;
    closing ||= flush(true).then(() => { if (!target.isDestroyed()) target.destroy(); });
    return closing;
  }

  function show() {
    if (plot.isMinimized()) plot.restore();
    plot.show(); plot.focus();
  }

  async function open() {
    if (plot) { if (!closing) show(); return; }
    const window = new BrowserWindow(windowOptions);
    plot = window; ready = false; closing = null;
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.webContents.on('render-process-gone', () => window.destroy());
    window.on('close', event => { event.preventDefault(); close(); });
    window.on('closed', () => {
      if (plot !== window) return;
      plot = null; ready = false; closing = null;
      waiting.forEach(done => done());
      status();
    });
    status();
    try { await load(window); } catch { if (!window.isDestroyed()) window.destroy(); }
  }

  const fromFrame = (event, window) => !!window && !window.isDestroyed()
    && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame;

  ipcMain.on('plot:host', (event, message) => {
    if (!fromFrame(event, getMainWindow()) || !message) return;
    const { type } = message;
    if (type === 'open') open();
    else if (type === 'focus') { if (plot) show(); }
    else if (type === 'close') close();
    else if (type === 'status') status();
    else if (type === 'release') toPlot({ type });
    else if (type === 'flush' && Number.isSafeInteger(message.id)) flush(!!message.hold).then(() => toMain({ type: 'flushed', id: message.id }));
    else if (type === 'state' && (message.docId === null || isText(message.docId))) toPlot(message);
  });

  ipcMain.on('plot:client', (event, message) => {
    if (!fromFrame(event, plot) || !message) return;
    const { type } = message;
    if (type === 'ready') { ready = true; toMain({ type }); }
    else if (type === 'save') toMain({ type });
    else if (type === 'return') close().then(() => {
      const main = getMainWindow();
      if (!main || main.isDestroyed()) return;
      if (main.isMinimized()) main.restore();
      main.focus();
      toMain({ type: 'returned' });
    });
    else if (type === 'flushed') waiting.get(message.id)?.();
    else if (type === 'change') {
      const { docId, session, seq, flow } = message;
      if (!isText(docId) || !isText(session) || !Number.isSafeInteger(seq)) return;
      try { validateFlow(flow); } catch { return; }
      toMain({ type, docId, session, seq, flow });
    }
  });

  return { close };
}

module.exports = { createPlotHost };
