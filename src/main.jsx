import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useLeakGuard, useSafeEventListener, useSafeInterval } from 'react-leak-guard';
import { bus, monitor } from './monitor';
import ScenarioLab from './scenarios';
import './style.css';

const modes = {
  guard: { name: 'React Leak Guard', label: 'Библиотека', desc: 'Таймер зарегистрирован в guard, подпиской управляет useSafeEventListener.' },
  react: { name: 'React + useEffect', label: 'Ручная очистка', desc: 'React очищает ресурсы через функции возврата из useEffect.' },
  broken: { name: 'Без очистки', label: 'Контрольный пример', desc: 'Намеренно оставленные таймер и подписка показывают, что именно обнаруживает демо.' },
};
function OrderCard({ updates }) {
  return <div className="orders"><div className="orders-head"><div><span className="pulse"/> Поток заказов <small>· локальная симуляция</small></div><span className="live">● LIVE</span></div><div className="order-line"><div className="avatar">K</div><div><b>Заказ #PD-2048</b><small>Новый заказ · обновления {updates}</small></div><strong>€ 124.00</strong></div><div className="order-line"><div className="avatar purple">M</div><div><b>Заказ #PD-2047</b><small>Подготовка к отправке</small></div><strong>€ 89.00</strong></div></div>;
}
function GuardOrders() {
  const guard = useLeakGuard('OrdersPanel');
  const start = useSafeInterval(guard);
  const [updates, setUpdates] = useState(0);
  const onOrder = useCallback(() => { monitor.calls++; setUpdates(v => v + 1); }, []);
  useSafeEventListener(guard, bus, 'order', onOrder);
  useEffect(() => { monitor.interval(() => start(() => setUpdates(v => v + 1), 1000)); }, [start]);
  return <OrderCard updates={updates}/>;
}
function ReactOrders({ cleanup }) {
  const [updates, setUpdates] = useState(0);
  const onOrder = useCallback(() => { monitor.calls++; setUpdates(v => v + 1); }, []);
  useEffect(() => {
    const id = monitor.interval(() => window.setInterval(() => setUpdates(v => v + 1), 1000));
    bus.addEventListener('order', onOrder);
    if (cleanup) return () => { window.clearInterval(id); bus.removeEventListener('order', onOrder); };
  }, [cleanup, onOrder]);
  return <OrderCard updates={updates}/>;
}
function OrdersPanel({ mode }) {
  return mode === 'guard' ? <GuardOrders /> : <ReactOrders cleanup={mode === 'react'} />;
}
function App() {
  const [mode, setMode] = useState('guard');
  const [active, setActive] = useState(false);
  const [cycles, setCycles] = useState(0);
  const [count, setCount] = useState(10);
  const [metrics, setMetrics] = useState(monitor.snapshot());
  const [history, setHistory] = useState([]);
  const [comparison, setComparison] = useState({});
  const refresh = () => setMetrics(monitor.snapshot());
  const toggle = () => { flushSync(() => setActive(!active)); refresh(); };
  const selectMode = (next) => { flushSync(() => setActive(false)); monitor.reset(); setMetrics(monitor.snapshot()); setCycles(0); setHistory([]); setMode(next); };
  const run = () => {
    flushSync(() => setActive(false)); monitor.reset();
    const points = [];
    for (let i = 1; i <= count; i++) {
      flushSync(() => setActive(true)); bus.dispatchEvent(new Event('order'));
      flushSync(() => setActive(false));
      const s = monitor.snapshot(); points.push({ cycle: i, ...s });
    }
    setCycles(count); setHistory(points); setComparison(prev => ({ ...prev, [mode]: { ...monitor.snapshot(), cycles: count } })); refresh();
  };
  const runAll = () => {
    const next = {}; let lastPoints = [];
    for (const approach of ['guard', 'react', 'broken']) {
      flushSync(() => { setActive(false); setMode(approach); });
      monitor.reset(); const points = [];
      for (let i = 1; i <= count; i++) {
        flushSync(() => setActive(true)); bus.dispatchEvent(new Event('order'));
        flushSync(() => setActive(false)); points.push({ cycle: i, ...monitor.snapshot() });
      }
      next[approach] = { ...monitor.snapshot(), cycles: count }; lastPoints = points;
    }
    setComparison(next); setCycles(count); setHistory(lastPoints); refresh();
  };
  const emit = () => { bus.dispatchEvent(new Event('order')); refresh(); };
  const reset = () => { flushSync(() => setActive(false)); monitor.reset(); setCycles(0); setHistory([]); setComparison({}); refresh(); };
  const max = Math.max(1, ...history.map(p => Math.max(p.timers, p.listeners)));
  return <div className="app"><aside><div className="brand"><span className="brand-icon">▧</span><div>PulseDesk<small>DEMO WORKSPACE</small></div></div><div className="side-label">РАБОЧЕЕ ПРОСТРАНСТВО</div><a className="side-item active" href="#overview">▦ <span>Обзор заказов</span></a><a className="side-item" href="#scenarios">◷ <span>Жизненный цикл</span></a><a className="side-item" href="#lab-summary">▥ <span>Результаты</span></a><div className="side-footer"><span className="dot"/> Локальное демо <small>Данные симулируются</small></div></aside><main><header><div><div className="crumb">Рабочее пространство <span>/</span> Обзор</div><h1>Мониторинг заказов</h1><p>Посмотрите, что происходит с ресурсами при переходах между экранами.</p></div><div className="tag">react-leak-guard <b>2.0.0</b></div></header><div className="banner"><span>✦</span><div><b>Зачем здесь Leak Guard?</b><p>Компонент подписывается на события и запускает таймер. Сравните очистку после его закрытия.</p></div></div><div className="grid"><section className="maincol" id="overview"><div className="card scenario"><div className="section-head"><div><div className="eyebrow">01 / СЦЕНАРИЙ</div><h2>Экран заказов</h2><p>Откройте компонент, создайте событие и закройте его.</p></div><span className={'status '+(active?'on':'')}>{active?'Компонент открыт':'Компонент закрыт'}</span></div><div className="widget">{active?<OrdersPanel mode={mode}/>:<div className="empty"><div className="empty-icon">▤</div><b>Экран заказов закрыт</b><p>Откройте экран, чтобы создать таймер и подписку.</p></div>}</div><div className="actions"><button className="primary" onClick={toggle}>{active?'Закрыть экран':'Открыть экран'}</button><button onClick={emit}>Отправить событие</button><button onClick={reset}>Сбросить</button></div></div><div className="card"><div className="section-head"><div><div className="eyebrow">02 / ЭКСПЕРИМЕНТ</div><h2>Повторные переходы</h2><p>Запустите цикл открытия и закрытия экрана и посмотрите результат.</p></div><span className="badge">Выполняется в браузере</span></div><div className="experiment"><label>Количество переходов<select value={count} onChange={e=>setCount(Number(e.target.value))}><option value="5">5 циклов</option><option value="10">10 циклов</option><option value="25">25 циклов</option><option value="50">50 циклов</option></select></label><button className="primary" onClick={run}>▶ Запустить проверку</button><button onClick={runAll}>Сравнить все три</button></div><div className="chart-title"><span>Оставшиеся ресурсы после закрытия</span><div><i className="legend green"/> Таймеры <i className="legend violet"/> Подписки</div></div><div className="chart">{history.length===0?<div className="chart-empty">Результаты появятся после запуска</div>:history.map((p,i)=><div className="bar-group" key={i} title={'Цикл '+p.cycle+': таймеры '+p.timers+', подписки '+p.listeners}><div className="bar timer" style={{height:Math.max(p.timers?4:0,p.timers/max*100)+'%'}}/><div className="bar listener" style={{height:Math.max(p.listeners?4:0,p.listeners/max*100)+'%'}}/></div>)}</div><div className="chart-foot"><span>{history.length?'1-й цикл':'Нет данных'}</span><span>{history.length?history.length+'-й цикл':''}</span></div><p className="note">Счётчики относятся только к ресурсам этого демонстрационного компонента. Это не измерение памяти, скорости или реального числа пользователей.</p></div></section><section className="rightcol"><div className="card"><div className="eyebrow">РЕЖИМ РЕАЛИЗАЦИИ</div><h2>Выберите подход</h2><p className="sub">Один экран — разные способы управления ресурсами.</p><div className="choices">{Object.entries(modes).map(([id,m])=><button className={'choice '+(mode===id?'chosen':'')} key={id} onClick={()=>selectMode(id)}><span className="radio"/><span><b>{m.name}</b><small>{m.label}</small></span></button>)}</div><div className="mode-note">{modes[mode].desc}</div></div><div className="card"><div className="eyebrow">РЕСУРСЫ ДЕМО</div><h2>Текущие показатели</h2><div className="metric"><span><i className="legend green"/> Активные таймеры</span><b>{metrics.timers}</b></div><div className="metric"><span><i className="legend violet"/> Активные подписки</span><b>{metrics.listeners}</b></div><div className="metric"><span>Обработано событий</span><b>{metrics.calls}</b></div><div className="metric"><span>Завершено циклов</span><b>{cycles}</b></div></div><div className="info"><b>Что показывает результат?</b><p>Если после закрытия счётчики равны нулю, созданные демо ресурсы очищены. Ручная очистка React тоже может дать ноль.</p><a href="https://www.npmjs.com/package/react-leak-guard/v/2.0.0" target="_blank" rel="noreferrer">О пакете в npm ↗</a></div></section></div><div className="card comparison-card" id="comparison-chart"><div className="section-head"><div><div className="eyebrow">СРАВНЕНИЕ ПОДХОДОВ</div><h2>Что осталось после закрытия экрана</h2><p>Запустите каждый подход или нажмите «Сравнить все три» — график покажет результаты рядом.</p></div><span className="badge">Результаты вашего запуска</span></div><div className="compare-legend"><span><i className="legend green"/> Таймеры</span><span><i className="legend violet"/> Подписки</span></div>{Object.entries(modes).map(([id, m]) => { const value = comparison[id]; const maxValue = Math.max(1, ...Object.values(comparison).map(x => Math.max(x.timers, x.listeners))); return <div className="compare-row" key={id}><div className="compare-name"><b>{m.name}</b><small>{value ? value.cycles + ' циклов' : 'Ещё не запущено'}</small></div><div className="compare-bars">{value ? <><div className="compare-line"><span>Таймеры</span><div className="compare-track"><i className="timer" style={{width:(value.timers / maxValue * 100) + '%'}}/></div><b>{value.timers}</b></div><div className="compare-line"><span>Подписки</span><div className="compare-track"><i className="listener" style={{width:(value.listeners / maxValue * 100) + '%'}}/></div><b>{value.listeners}</b></div></> : <div className="compare-missing">Нет данных</div>}</div></div>})}<p className="note">Ноль означает, что ресурсы этого примера очищены. «Без очистки» — намеренно некорректный контроль. Память и скорость не измерялись; сравнивайте запуски с одинаковым числом циклов.</p></div><ScenarioLab/><footer>PulseDesk · демонстрация жизненного цикла React · результаты относятся только к этому примеру</footer></main></div>
}
createRoot(document.getElementById('root')).render(<App />);
