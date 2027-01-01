import React, { useLayoutEffect, useRef, useState } from 'react';
import { calendarWeeks, dateOfDay, levelOf, levelThresholds, monthLabels } from './daily.mjs';
import { readDailyRecord } from './dailyStore.js';
import DailyCount, { useDaily } from './DailyCount.jsx';

// Keep in step with .writing-calendar in typing.css.
const cell = 11, gap = 3, labelWidth = 18, padding = 26;
const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
const ranges = [`0字`, ...levelThresholds.map(value => `${value.toLocaleString()}字以上`)];

function dayText(key, count, today) {
  const date = dateOfDay(key);
  const year = key.slice(0, 4) === today.slice(0, 4) ? '' : `${date.getFullYear()}年`;
  return `${year}${date.getMonth() + 1}月${date.getDate()}日　${count.toLocaleString()}字`;
}

// Characters written per local day. Fits as many weeks as its width allows, up to `weeks`.
export default function WritingCalendar({ weeks = 53 }) {
  const { today, count, streak } = useDaily();
  const frame = useRef(null), cells = useRef(new Map());
  const [fit, setFit] = useState(0), [active, setActive] = useState(''), [shown, setShown] = useState('');

  useLayoutEffect(() => {
    const measure = () => setFit(Math.max(4, Math.floor((frame.current.clientWidth - padding - labelWidth) / (cell + gap))));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const columns = fit ? calendarWeeks(readDailyRecord(), Math.min(weeks, fit), today) : [];
  const days = columns.flat().filter(Boolean);
  const focusKey = days.some(day => day.key === active) ? active : today;
  const written = days.filter(day => day.count > 0);
  const total = written.reduce((sum, day) => sum + day.count, 0);
  const summary = `直近${columns.length}週間で書いた日は${written.length}日、合計${total.toLocaleString()}字です。今日は${count.toLocaleString()}字です。矢印キーで日を移動できます。`;

  let tip = null;
  columns.forEach((column, x) => column.forEach((day, y) => {
    if (day?.key !== shown) return;
    const align = x < 6 ? 'start' : x > columns.length - 7 ? 'end' : 'center';
    const left = labelWidth + x * (cell + gap) + (align === 'start' ? 0 : align === 'end' ? cell : cell / 2);
    tip = <span className={`calendar-tip ${align}`} style={{ left, top: y * (cell + gap) }} aria-hidden="true">{dayText(day.key, day.count, today)}</span>;
  }));

  function move(event) {
    const x = columns.findIndex(column => column.some(day => day?.key === focusKey));
    const y = columns[x]?.findIndex(day => day?.key === focusKey);
    const next = {
      ArrowLeft: columns[x - 1]?.[y], ArrowRight: columns[x + 1] && (columns[x + 1][y] || columns[x + 1].filter(Boolean).at(-1)),
      ArrowUp: columns[x]?.[y - 1], ArrowDown: columns[x]?.[y + 1], Home: days[0], End: days.at(-1)
    };
    if (event.key === 'Escape') return setShown('');
    if (!(event.key in next)) return;
    event.preventDefault();
    const target = next[event.key];
    if (target) cells.current.get(target.key)?.focus();
  }

  return <div className="writing-calendar" ref={frame}>
    <section className="calendar-card" aria-label="執筆の記録">
      <div className="calendar-head">
        <DailyCount count={count} streak={streak}/>
        <span className="calendar-legend" role="img" aria-label={`色の濃さは文字数：${ranges.join('、')}`}>少ない{ranges.map((range, level) => <i key={range} data-level={level} title={range}/>)}多い</span>
      </div>
      {!!columns.length && <>
        <div className="calendar-months" aria-hidden="true">{monthLabels(columns).map(({ index, month }) => <span key={index} style={{ left: labelWidth + index * (cell + gap) }}>{month}月</span>)}</div>
        <div className="calendar-plot">
          <div role="grid" aria-label="日ごとの文字数" aria-describedby="writing-calendar-summary" onKeyDown={move} onPointerLeave={event => event.pointerType === 'mouse' && setShown('')}>
            {weekdays.map((weekday, y) => <div role="row" className="calendar-row" key={weekday}>
              <span role="rowheader" aria-label={`${weekday}曜日`}>{y % 2 ? weekday : ''}</span>
              {columns.map((column, x) => {
                const day = column[y];
                if (!day) return <span role="gridcell" key={x}/>;
                return <span role="gridcell" key={x} ref={node => node ? cells.current.set(day.key, node) : cells.current.delete(day.key)}
                  className={day.key === today ? 'calendar-day today' : 'calendar-day'} data-day={day.key} data-level={levelOf(day.count)}
                  tabIndex={day.key === focusKey ? 0 : -1} aria-label={dayText(day.key, day.count, today)}
                  onPointerEnter={() => setShown(day.key)} onFocus={() => { setActive(day.key); setShown(day.key); }} onBlur={() => setShown('')}/>;
              })}
            </div>)}
          </div>
          {tip}
        </div>
      </>}
      <p id="writing-calendar-summary" className="calendar-summary">{summary}</p>
    </section>
  </div>;
}
