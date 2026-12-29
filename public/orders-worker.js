let counter = 0;
const timer = setInterval(() => postMessage({ type: 'tick', count: ++counter }), 300);
onmessage = event => { if (event.data === 'stop') { clearInterval(timer); close(); } };
