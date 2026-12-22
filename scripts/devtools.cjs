const { setTimeout: pause } = require('node:timers/promises');
async function waitFor(check, label, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let recentError;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      recentError = error;
    }
    await pause(50);
  }
  throw new Error(`Timed out waiting for ${label}`, { cause: recentError });
}

async function openDevTools(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let count = 0;
  const calls = new Map();
  const exceptions = [];
  socket.addEventListener('close', () => {
    for (const { timer, reject } of calls.values()) {
      clearTimeout(timer);
      reject(new Error('DevTools connection closed'));
    }
    calls.clear();
  });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const pending = calls.get(message.id);
    if (pending) {
      calls.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params.exceptionDetails;
      exceptions.push(detail.exception?.description ?? detail.text);
    }
  });
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = ++count;
    const timer = setTimeout(() => {
      calls.delete(id);
      reject(new Error(`Chrome did not answer ${method}`));
    }, 25_000);
    calls.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    }
    return result.result.value;
  };
  return { send, evaluate, exceptions, close: () => socket.close() };
}


module.exports = { waitFor, openDevTools };
