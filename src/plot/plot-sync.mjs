// Messages between the main window (owner and only saver of the scenario) and the
// separate plot window. `session` identifies one loaded scenario in one run of the
// main window; `seq` / `ack` let the plot keep an edit until the owner has it.

export const idleClient = { docId: null, session: null, flow: null, title: '', appearance: null, saveState: 'saved', seq: 0 };

// A change is applied only to the very load of the scenario it was made on.
export function acceptsChange(sent, currentId, message) {
  return !!sent.session && message.session === sent.session
    && message.docId === sent.docId && message.docId === currentId;
}

const change = state => ({ type: 'change', docId: state.docId, session: state.session, seq: state.seq, flow: state.flow });

export function clientChange(state, flow) {
  if (!state.session) return { state, send: null };
  const next = { ...state, flow, seq: state.seq + 1 };
  return { state: next, send: change(next) };
}

export function clientReceive(state, message) {
  const shared = { appearance: message.appearance, saveState: message.saveState || 'saved' };
  if (!message.docId) return { state: { ...idleClient, ...shared, seq: state.seq }, send: null };
  const base = { ...state, ...shared, docId: message.docId, session: message.session, title: message.title };
  if (message.session !== state.session) {
    // Without the cards there is nothing to show yet; ask for the whole state.
    if (!message.flow) return { state: { ...idleClient, ...shared, seq: state.seq }, send: { type: 'ready' } };
    return { state: { ...base, flow: message.flow, sent: state.seq }, send: null };
  }
  const pending = state.seq > Math.max(message.ack || 0, state.sent || 0);
  if (!pending) return { state: { ...base, flow: message.flow || state.flow }, send: null };
  // The scenario was renamed to a conflict copy before it received the edit: send it again.
  if (message.docId !== state.docId) {
    const next = { ...base, seq: state.seq + 1 };
    return { state: next, send: change(next) };
  }
  return { state: base, send: null };
}
