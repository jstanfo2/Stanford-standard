/**
 * Section 9 — Fitness.
 *
 * Two inputs, no new API:
 *   1. The weekly training split in CONFIG.FITNESS.PLAN (day-of-week keyed).
 *   2. Anything already on the calendar that looks like training — gym
 *      sessions, runs, races, practices. These are reused from the Calendar
 *      section's items rather than re-reading Calendar, so the section
 *      reflects the real day rather than only the plan.
 *
 * Calendar entries take precedence in the display: if you've actually got a
 * 6am run on the calendar, that's the day, whatever the split says.
 */

/**
 * @param {Array<Object>} calendarItems items from getCalendar_().items
 * @return {{today, tomorrow, scheduled, plan_only}}
 */
function getFitness_(calendarItems) {
  const now = today_();
  const todayKey = fmtDate_(now, 'yyyy-MM-dd');
  const tomorrowKey = fmtDate_(addDays_(now, 1), 'yyyy-MM-dd');

  const scheduled = matchTrainingEvents_(calendarItems || []);
  const todayScheduled = scheduled.filter(function (e) { return e.date === todayKey; });
  const tomorrowScheduled = scheduled.filter(function (e) { return e.date === tomorrowKey; });

  return {
    today: fitnessDay_(now, 'Today', todayScheduled),
    tomorrow: CONFIG.FITNESS.SHOW_TOMORROW
      ? fitnessDay_(addDays_(now, 1), fmtDate_(addDays_(now, 1), 'EEEE'), tomorrowScheduled)
      : null,
    scheduled: scheduled,
    plan_only: !scheduled.length
  };
}

function fitnessDay_(date, label, scheduled) {
  // 'u' is ISO day-of-week 1..7 (Mon..Sun); %7 maps it to 0=Sun..6=Sat to match
  // the CONFIG.FITNESS.PLAN keys.
  const dow = Number(fmtDate_(date, 'u')) % 7;
  const plan = CONFIG.FITNESS.PLAN[dow] || { focus: '', detail: '' };

  return {
    label: label,
    date: fmtDate_(date, 'yyyy-MM-dd'),
    day_long: fmtDate_(date, 'EEEE'),
    focus: plan.focus || '',
    detail: plan.detail || '',
    scheduled: scheduled.map(function (e) {
      return { title: e.title, when: e.when, location: e.location };
    })
  };
}

/** Calendar items whose title looks like training. */
function matchTrainingEvents_(items) {
  const keywords = CONFIG.FITNESS.CALENDAR_KEYWORDS.map(function (k) { return k.toLowerCase(); });

  return items.filter(function (i) {
    const title = String(i.title || '').toLowerCase();
    return keywords.some(function (k) { return title.indexOf(k) !== -1; });
  });
}
