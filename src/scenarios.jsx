import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { globalEngine, useLeakGuard, useSafeFetch, useSafeState, useSafeWebSocket, useSafeWorker } from 'react-leak-guard';

const items = {
  fetch: { title: 'Загрузка заказа', detail: 'Сервер начинает отдавать ответ; закройте экран до завершения, чтобы отменить чтение.', icon: '⇣' },
  socket: { title: 'Канал обновлений', detail: 'WebSocket подключается к локальному серверу и закрывается при уходе с экрана.', icon: '↔' },
  worker: { title: 'Фоновая обработка', detail: 'Настоящий Web Worker отправляет сообщения, пока открыт экран.', icon: '⚙' },
  state: { title: 'Позднее обновление', detail: 'Имитируйте вызов setter после ухода компонента и проверьте отчёт библиотеки.', icon: '◎' },
};
const examples = {
  fetch: {
    guard: "const guard = useLeakGuard('Order');\nconst safeFetch = useSafeFetch(guard);\nuseEffect(() => {\n  safeFetch('/api/order')\n    .then(response => response.json())\n    .catch(handleError);\n}, [safeFetch]);",
    react: "useEffect(() => {\n  const controller = new AbortController();\n  fetch('/api/order', { signal: controller.signal })\n    .then(response => response.json())\n    .catch(handleError);\n  return () => controller.abort();\n}, []);",
  },
  socket: {
    guard: "const guard = useLeakGuard('Order');\nconst socket = useSafeWebSocket(guard, url);\n// Подпишитесь на сообщения после создания socket.",
    react: "useEffect(() => {\n  const socket = new WebSocket(url);\n  return () => socket.close();\n}, [url]);",
  },
  worker: {
    guard: "const guard = useLeakGuard('Order');\nconst worker = useSafeWorker(guard, '/orders-worker.js');\n// Подпишитесь на сообщения после создания worker.",
    react: "useEffect(() => {\n  const worker = new Worker('/orders-worker.js');\n  return () => worker.terminate();\n}, []);",
  },
  state: {
    guard: "const guard = useLeakGuard('Order');\nconst [value, setValue] = useSafeState(guard, 'Order', 0);\n// После размонтирования setValue блокируется.\nconst report = globalEngine.getReport();",
    react: "const [value, setValue] = useState(0);\n// React не предоставляет такой отчёт в этом примере.\n// Корректная очистка отменяет источник работы.",
  },
};
function GuardFetch({ emit }) {
  const guard = useLeakGuard('DemoFetch'); const safeFetch = useSafeFetch(guard);
  useEffect(() => {
    emit('Запрос отправлен', 'started');
    safeFetch('/api/order').then(async response => { emit('Заголовки получены, тело читается', 'reading'); await response.json(); emit('Ответ прочитан', 'completed'); })
      .catch(error => emit(error.name === 'AbortError' ? 'Запрос отменён' : 'Ошибка чтения (' + error.name + '): ' + error.message, error.name === 'AbortError' ? 'aborted' : 'error'));
  }, [safeFetch, emit]);
  return null;
}
function ReactFetch({ emit }) {
  useEffect(() => {
    const controller = new AbortController(); emit('Запрос отправлен', 'started');
    fetch('/api/order', { signal: controller.signal }).then(async response => { emit('Заголовки получены, тело читается', 'reading'); await response.json(); emit('Ответ прочитан', 'completed'); })
      .catch(error => emit(error.name === 'AbortError' ? 'Запрос отменён' : 'Ошибка чтения (' + error.name + '): ' + error.message, error.name === 'AbortError' ? 'aborted' : 'error'));
    return () => controller.abort();
  }, [emit]);
  return null;
}
function observeSocket(socket, emit) {
  const opened = () => emit('WebSocket подключён', 'opened');
  const message = () => emit('Получено сообщение WebSocket', 'message');
  const closed = () => emit('WebSocket закрыт', 'closed');
  const error = () => emit('Ошибка WebSocket', 'error');
  socket.addEventListener('open', opened); socket.addEventListener('message', message);
  socket.addEventListener('close', closed, { once: true }); socket.addEventListener('error', error, { once: true });
  return () => { socket.removeEventListener('open', opened); socket.removeEventListener('message', message); };
}
function GuardSocket({ emit }) {
  const guard = useLeakGuard('DemoSocket'); const socket = useSafeWebSocket(guard, 'ws://' + location.host + '/demo/ws');
  useEffect(() => { if (!socket) return; return observeSocket(socket, emit); }, [socket, emit]);
  return null;
}
function ReactSocket({ emit }) {
  useEffect(() => { const socket = new WebSocket('ws://' + location.host + '/demo/ws'); const stop = observeSocket(socket, emit); return () => { stop(); socket.close(); }; }, [emit]);
  return null;
}
function observeWorker(worker, emit) {
  const original = worker.terminate.bind(worker); let terminated = false;
  worker.terminate = () => { if (!terminated) { terminated = true; original(); emit('Worker остановлен', 'terminated'); } };
  const handler = () => emit('Worker обработал сообщение', 'message');
  worker.addEventListener('message', handler); emit('Worker запущен', 'opened');
  return () => worker.removeEventListener('message', handler);
}
function GuardWorker({ emit }) {
  const guard = useLeakGuard('DemoWorker'); const worker = useSafeWorker(guard, '/orders-worker.js');
  useEffect(() => { if (!worker) return; return observeWorker(worker, emit); }, [worker, emit]);
  return null;
}
function ReactWorker({ emit }) {
  useEffect(() => { const worker = new Worker('/orders-worker.js'); const stop = observeWorker(worker, emit); return () => { stop(); worker.terminate(); }; }, [emit]);
  return null;
}
function GuardState({ capture, emit }) {
  const guard = useLeakGuard('DemoState'); const [value, setValue] = useSafeState(guard, 'DemoState', 0);
  useEffect(() => { capture(setValue); emit('Setter создан', 'opened'); }, [capture, emit, setValue]);
  return <div className="lab-value">Значение: {value}</div>;
}
function ReactState({ capture, emit }) {
  const [value, setValue] = useState(0);
  useEffect(() => { capture(setValue); emit('Setter создан', 'opened'); }, [capture, emit]);
  return <div className="lab-value">Значение: {value}</div>;
}
function RunView({ run, onEvent, capture }) {
  const emit = useCallback((message, status) => onEvent(run, message, status), [run, onEvent]);
  const Component = components[run.scenario][run.mode === 'guard' ? 0 : 1];
  return <Component emit={emit} capture={capture} />;
}
const components = { fetch: [GuardFetch, ReactFetch], socket: [GuardSocket, ReactSocket], worker: [GuardWorker, ReactWorker], state: [GuardState, ReactState] };

export default function ScenarioLab() {
  const [scenario, setScenario] = useState('fetch'); const [mode, setMode] = useState('guard'); const [mounted, setMounted] = useState(false);
  const [events, setEvents] = useState([]); const [summary, setSummary] = useState([]); const setter = useRef(null); const activeRun = useRef(null); const runSequence = useRef(0);
  const record = useCallback((run, message, status) => {
    if (!run) return;
    const event = { runId: run.id, time: new Date().toISOString(), scenario: run.scenario, mode: run.mode, message, status };
    setEvents(prev => [...prev.slice(-999), event]);
    setSummary(prev => {
      const key = run.scenario + ':' + run.mode; const existing = prev.filter(row => row.key !== key);
      return [...existing, { key, scenario: run.scenario, mode: run.mode, message, status, time: event.time }];
    });
  }, []);
  const capture = useCallback(value => { setter.current = value; }, []);
  const close = () => { if (!mounted) return; record(activeRun.current, 'Закрытие экрана', 'closing'); flushSync(() => setMounted(false)); };
  const choose = (next, kind) => { close(); if (kind === 'scenario') setScenario(next); else setMode(next); setter.current = null; };
  const open = () => {
    if (mounted) return;
    activeRun.current = { id: ++runSequence.current, scenario, mode };
    setter.current = null;
    flushSync(() => setMounted(true));
  };
  const trySetter = () => {
    if (!setter.current || mounted) return;
    if (mode === 'guard') {
      const before = globalEngine.getReport().totalLeaks;
      setter.current(v => v + 1);
      const after = globalEngine.getReport().totalLeaks;
      record(activeRun.current, after > before ? 'Попытка заблокирована и записана в отчёт' : 'Нет новой записи: проверьте лимит отчёта', after > before ? 'blocked' : 'unknown');
    } else { setter.current(v => v + 1); record(activeRun.current, 'Вызван setter React после размонтирования; отдельный отчёт отсутствует', 'unreported'); }
  };
  const exportResults = () => {
    const payload = { schema: 1, exportedAt: new Date().toISOString(), package: 'react-leak-guard@2.0.0', description: 'Local demonstration events, not memory or performance measurements', summary, events };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'pulsedesk-results.json'; a.click(); URL.revokeObjectURL(url);
  };
  const currentEvents = events.filter(event => event.runId === activeRun.current?.id);
  return <section className="labs" id="scenarios"><div className="labs-title"><div><div className="eyebrow">03 / ПРАКТИЧЕСКИЕ СЦЕНАРИИ</div><h2>Ресурсы в действии</h2><p>Запускайте реальные браузерные ресурсы и наблюдайте, что происходит при уходе с экрана.</p></div><span className="badge">npm · 2.0.0</span></div>
    <div className="lab-tabs" role="group" aria-label="Сценарий">{Object.entries(items).map(([key, item]) => <button key={key} aria-pressed={scenario === key} className={scenario === key ? 'selected' : ''} onClick={() => choose(key, 'scenario')}><span>{item.icon}</span>{item.title}</button>)}</div>
    <div className="lab-grid"><div className="card lab-control"><div className="eyebrow">СЦЕНАРИЙ</div><h2>{items[scenario].title}</h2><p className="sub">{items[scenario].detail}</p>
      <div className="lab-approach" role="group" aria-label="Подход"><button aria-pressed={mode === 'guard'} className={mode === 'guard' ? 'selected' : ''} onClick={() => choose('guard', 'mode')}>Leak Guard</button><button aria-pressed={mode === 'react'} className={mode === 'react' ? 'selected' : ''} onClick={() => choose('react', 'mode')}>React вручную</button></div>
      <div className="lab-stage"><span className={'stage-dot ' + (mounted ? 'active' : '')}/><div><b>{mounted ? 'Экран открыт' : 'Экран закрыт'}</b><small>{mounted ? 'Ресурс создан или запускается' : 'Откройте сценарий, чтобы начать'}</small></div>{mounted && <RunView run={activeRun.current} onEvent={record} capture={capture}/>}</div>
      <div className="actions"><button className="primary" onClick={mounted ? close : open}>{mounted ? 'Закрыть сценарий' : 'Открыть сценарий'}</button>{scenario === 'state' && <button disabled={mounted || !setter.current} onClick={trySetter}>Вызвать поздний setter</button>}</div>
      {scenario === 'state' && <p className="note">Запись о setter — сигнал для проверки, а не доказанная утечка памяти. Отчёт ограничен 1 000 записями.</p>}
      <div className="event-title">Ход сценария <span>{currentEvents.length} событий</span></div><div className="event-log" aria-live="polite">{currentEvents.length ? currentEvents.map((e, i) => <div key={i}><span className="event-dot"/><span>{e.message}</span><small>{new Date(e.time).toLocaleTimeString()}</small></div>) : <p>События появятся после запуска сценария.</p>}</div>
    </div><div className="card lab-code"><div className="eyebrow">СРАВНЕНИЕ КОДА</div><h2>{mode === 'guard' ? 'React Leak Guard' : 'React + useEffect'}</h2><p className="sub">Ключевой фрагмент; полный рабочий код находится в репозитории.</p><pre><code>{examples[scenario][mode]}</code></pre><p className="note">Примеры показывают подход к управлению ресурсами, а не измерение скорости или памяти.</p></div></div>
    <div className="card lab-summary" id="lab-summary"><div className="section-head"><div><div className="eyebrow">04 / СВОДКА</div><h2>Результаты текущей сессии</h2><p>Последнее наблюдение для каждого запущенного сценария и подхода.</p></div><button onClick={exportResults} disabled={!summary.length}>↓ Скачать JSON</button></div><div className="lab-table"><table><thead><tr><th>Сценарий</th><th>Подход</th><th>Последнее событие</th><th>Время</th></tr></thead><tbody>{summary.length ? summary.map(row => <tr key={row.key}><td>{items[row.scenario].title}</td><td>{row.mode === 'guard' ? 'Leak Guard' : 'React вручную'}</td><td>{row.message}</td><td>{new Date(row.time).toLocaleTimeString()}</td></tr>) : <tr><td colSpan="4">Пока нет выполненных сценариев</td></tr>}</tbody></table></div><p className="note">События наблюдаются только в текущем браузере. Ошибка чтения не классифицируется как отмена без AbortError. Сводка не измеряет память или производительность.</p></div>
  </section>;
}
