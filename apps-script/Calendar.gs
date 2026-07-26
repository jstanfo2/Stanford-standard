/**
 * Section 3 — Calendar.
 *
 * Reminder details come from the existing Google Calendar / Google Tasks
 * integration — the same calendars already used for the kids' sports schedules
 * and household reminders. No separate reminder store is introduced.
 *
 * Google's standalone Reminders product was folded into Google Tasks, so
 * "reminders" here means: timed + all-day calendar events across the
 * configured calendars, plus Tasks items due in the window.
 *
 * The Fitness section reuses these same items rather than re-reading Calendar.
 */

/**
 * @return {{items: Array<Object>, lines: Array<string>}}
 *   `items` is structured; `lines` preserves the original string[] shape the
 *   viewer/email previously consumed.
 */
function getCalendar_() {
  const start = today_();
  const end = addDays_(start, Math.max(1, CONFIG.CALENDAR.DAYS_AHEAD));

  let items = [];
  items = items.concat(calendarEvents_(start, end));

  if (CONFIG.CALENDAR.INCLUDE_TASKS) {
    items = items.concat(taskItems_(start, end));
  }

  items.sort(function (a, b) {
    if (a.sort_key === b.sort_key) return a.title.localeCompare(b.title);
    return a.sort_key < b.sort_key ? -1 : 1;
  });

  items = dedupeItems_(items).slice(0, CONFIG.CALENDAR.MAX_ITEMS);

  return {
    items: items,
    lines: items.map(function (i) {
      return (i.when ? i.when + ' — ' : '') + i.title +
        (i.location ? ' (' + i.location + ')' : '');
    })
  };
}

/* ---------------------------------------------------------------- *
 * Calendar
 * ---------------------------------------------------------------- */

function calendarEvents_(start, end) {
  const out = [];
  const todayStr = fmtDate_(start, 'yyyy-MM-dd');

  CONFIG.CALENDAR.CALENDAR_IDS.forEach(function (id) {
    let cal;
    try {
      cal = (id === 'primary')
        ? CalendarApp.getDefaultCalendar()
        : CalendarApp.getCalendarById(id);
    } catch (e) {
      Logger.log('calendar %s unavailable: %s', id, e);
      return;
    }
    if (!cal) {
      Logger.log('calendar %s not found or not shared with this account', id);
      return;
    }

    let events = [];
    try {
      events = cal.getEvents(start, end);
    } catch (e) {
      Logger.log('getEvents failed for %s: %s', id, e);
      return;
    }

    events.forEach(function (ev) {
      const allDay = ev.isAllDayEvent();
      const s = ev.getStartTime();
      const e = ev.getEndTime();

      if (allDay) {
        const spanDays = Math.round((e.getTime() - s.getTime()) / 86400000);
        if (spanDays > CONFIG.CALENDAR.MAX_ALL_DAY_SPAN_DAYS) return;
      }

      const dayStr = fmtDate_(s, 'yyyy-MM-dd');
      const dayLabel = dayStr === todayStr ? 'Today' : fmtDate_(s, 'EEE');
      const when = allDay
        ? dayLabel + ' · all day'
        : dayLabel + ' ' + fmtDate_(s, 'h:mm a');

      out.push({
        source: 'calendar',
        calendar: cal.getName(),
        title: ev.getTitle(),
        when: when,
        date: dayStr,
        all_day: allDay,
        start: s.toISOString(),
        location: ev.getLocation() || '',
        notes: plain_(ev.getDescription() || '').slice(0, 200),
        sort_key: (allDay ? dayStr + ' 00:00' : dayStr + ' ' + fmtDate_(s, 'HH:mm'))
      });
    });
  });

  return out;
}

/* ---------------------------------------------------------------- *
 * Google Tasks (where Google Reminders now live)
 *
 * Requires the Tasks advanced service: Services > add "Tasks API".
 * If it isn't enabled we skip silently rather than breaking the build.
 * ---------------------------------------------------------------- */

function taskItems_(start, end) {
  if (typeof Tasks === 'undefined' || !Tasks.Tasklists) {
    Logger.log('Tasks advanced service not enabled; skipping task reminders.');
    return [];
  }

  const out = [];
  const todayStr = fmtDate_(start, 'yyyy-MM-dd');

  try {
    const lists = (Tasks.Tasklists.list({ maxResults: 50 }).items) || [];
    lists.forEach(function (list) {
      const res = Tasks.Tasks.list(list.id, {
        showCompleted: false,
        showHidden: false,
        dueMin: start.toISOString(),
        dueMax: end.toISOString(),
        maxResults: 50
      });
      (res.items || []).forEach(function (t) {
        if (!t.title) return;
        const due = t.due ? new Date(t.due) : null;
        const dayStr = due ? fmtDate_(due, 'yyyy-MM-dd') : todayStr;
        const dayLabel = dayStr === todayStr ? 'Today' : fmtDate_(due || start, 'EEE');

        out.push({
          source: 'tasks',
          calendar: list.title || 'Tasks',
          title: t.title,
          when: dayLabel + ' · task',
          date: dayStr,
          all_day: true,
          start: due ? due.toISOString() : '',
          location: '',
          notes: plain_(t.notes || '').slice(0, 200),
          sort_key: dayStr + ' 00:00'
        });
      });
    });
  } catch (e) {
    Logger.log('Tasks lookup failed: %s', e);
  }

  return out;
}

/** Same event on two shared calendars shows up twice; collapse those. */
function dedupeItems_(items) {
  const seen = {};
  return items.filter(function (i) {
    const k = (i.title || '').toLowerCase() + '|' + i.sort_key;
    if (seen[k]) return false;
    seen[k] = true;
    return true;
  });
}
