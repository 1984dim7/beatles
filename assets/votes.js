// Call initVotes(root, { apiBase }) on a page containing these forms:
// <form data-vote="song/section/part"> with radios or submit buttons named
// "option" (value = option id), a submit button for radios, an initially hidden
// <ul data-vote-results>, and a [data-vote-status] aria-live="polite" region.
// The list is `hidden` until this visitor has voted. The site's answer rows are
// that list: CSS keeps them visible and only the counts and fill wait for the
// vote, so put <li data-option="id"><span data-count></span></li> in each row.
// Each row gets --share (its part of the total) for the fill.
// <form data-note="song/section/part"> with a submit button, fields named at
// (seconds or m:ss), name (optional), body, a [data-vote-status] live region,
// and a <ul data-notes>. The lists and live regions belong inside their forms.
// Reserve space for live regions and async lists in the page layout as needed.
// Optional Turnstile widgets supply a field named cf-turnstile-response. On the
// form's wtb:turnstile-reset event, reset that widget using its render ID.
// The API base is an origin or a prefix before /api. Use "." for local preview.

const voterKey = 'wtb-voter';
let sessionVoter;
let sessionQuestions;

function votedQuestions(voter) {
  if (sessionQuestions) return sessionQuestions;
  try {
    const stored = JSON.parse(localStorage.getItem(`wtb-voted:${voter}`));
    if (Array.isArray(stored)) return (sessionQuestions = new Set(stored.slice(-100)));
  } catch {
    // A missing or unreadable list means there is no saved vote history.
  }
  return (sessionQuestions = new Set());
}

function rememberVote(voter, question) {
  const questions = votedQuestions(voter);
  questions.delete(question);
  questions.add(question);
  if (questions.size > 100) questions.delete(questions.values().next().value);
  try {
    localStorage.setItem(`wtb-voted:${voter}`, JSON.stringify([...questions]));
  } catch {
    // Keep the history for the current page when storage is unavailable.
  }
}

function voterId() {
  if (sessionVoter) return sessionVoter;
  try {
    const stored = localStorage.getItem(voterKey);
    if (/^[a-zA-Z0-9_-]{20,80}$/.test(stored ?? '')) return (sessionVoter = stored);
  } catch {
    // Storage may be unavailable in private windows or embedded pages.
  }
  sessionVoter = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, '0')).join('');
  try {
    localStorage.setItem(voterKey, sessionVoter);
  } catch {
    // The in-memory ID still supports voting and changing a vote on this page.
  }
  return sessionVoter;
}

function optionLabel(control) {
  return control.getAttribute('aria-label') || control.labels?.[0]?.textContent.trim() ||
    control.textContent.trim() || control.value;
}

function renderVote(form, vote) {
  const list = form.querySelector('[data-vote-results]');
  const controls = [...form.querySelectorAll('[name="option"]')];
  for (const control of controls) {
    const chosen = control.value === vote.mine;
    control.toggleAttribute('data-voted', chosen);
    if (control.type === 'radio' && vote.mine) control.checked = chosen;
    if (control.tagName === 'BUTTON') control.setAttribute('aria-pressed', String(chosen));
  }
  if (!list) return;
  list.hidden = !vote.mine;
  if (!vote.mine) return;
  const existing = new Map([...list.querySelectorAll('[data-option]')].map((row) => [row.dataset.option, row]));
  const total = Object.values(vote.counts).reduce((sum, count) => sum + count, 0);
  for (const control of controls) {
    let row = existing.get(control.value);
    if (!row) {
      row = form.ownerDocument.createElement('li');
      row.dataset.option = control.value;
      list.append(row);
    }
    row.toggleAttribute('data-voted', control.value === vote.mine);
    const count = vote.counts[control.value] ?? 0;
    const slot = row.querySelector('[data-count]');
    if (slot) slot.textContent = `${count.toLocaleString('en')} ${count === 1 ? 'vote' : 'votes'}`;
    else row.textContent = `${optionLabel(control)}: ${count}`;
    row.style?.setProperty('--share', `${total ? (count / total) * 100 : 0}%`);
  }
}

function renderNotes(form, notes) {
  const list = form.querySelector('[data-notes]');
  if (!list) return;
  list.replaceChildren(...notes.filter((note) => note.q === form.dataset.note).map((note) => {
    const row = form.ownerDocument.createElement('li');
    const time = Math.floor(note.at);
    const stamp = `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;
    row.textContent = `${stamp} · ${note.name || 'Anonymous'} · ${note.body}`;
    return row;
  }));
}

function setStatus(form, message) {
  const status = form.querySelector('[data-vote-status]');
  if (status) status.textContent = message;
}

function resetTurnstile(form, data) {
  if (data.has('cf-turnstile-response')) form.dispatchEvent(new Event('wtb:turnstile-reset'));
}

function disableControls(forms, selector) {
  const controls = forms.flatMap((form) => [...form.querySelectorAll(selector)]).filter((control) => !control.matches(':disabled'));
  const doc = forms[0].ownerDocument;
  const focused = controls.includes(doc.activeElement) ? doc.activeElement : null;
  for (const control of controls) control.disabled = true;
  return () => {
    for (const control of controls) control.disabled = false;
    if (focused && doc.activeElement === doc.body) focused.focus({ preventScroll: true });
  };
}

const submitControls = 'button:not([type]), [type="submit"], input[type="image"]';

function seconds(value) {
  if (/^\d+:[0-5]\d(?:\.\d+)?$/.test(value)) {
    const [minutes, remainder] = value.split(':').map(Number);
    return minutes * 60 + remainder;
  }
  return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
}

export function initVotes(root, { apiBase } = {}) {
  if (!apiBase) return;
  const voteForms = [...root.querySelectorAll('form[data-vote]:not([data-votes-bound])')];
  const noteForms = [...root.querySelectorAll('form[data-note]:not([data-votes-bound])')];
  if (!voteForms.length && !noteForms.length) return;
  const prefix = apiBase === '.' ? '' : apiBase.replace(/\/$/, '');
  const voter = voterId();
  const writing = new Set();
  const submitted = new Set();

  async function request(path, payload) {
    const signal = AbortSignal.timeout(8000);
    let response;
    try {
      response = await fetch(`${prefix}/api/${path}`, payload ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, voter }),
        signal,
      } : { signal, headers: path.startsWith('votes?') ? { 'X-Voter-ID': voter } : {} });
    } catch {
      throw new Error(signal.aborted ? 'Request timed out. Try again.' : 'Could not connect. Try again.');
    }
    if (!response.ok) {
      throw new Error(response.status === 429 ? 'Too many submissions. Try again later.' :
        response.status === 422 ? 'Check the time, name and note. Links are not allowed.' :
          response.status === 403 ? 'Complete the verification and try again.' : 'Could not connect. Try again.');
    }
    return response.json().catch(() => {
      throw new Error(signal.aborted ? 'Request timed out. Try again.' : 'Could not read the response. Try again.');
    });
  }

  for (const form of voteForms) {
    form.setAttribute('data-votes-bound', '');
    const q = form.dataset.vote;
    const list = form.querySelector('[data-vote-results]');
    if (list) list.hidden = true;
    async function submit(control) {
      const data = new FormData(form);
      const option = control?.name === 'option' ? control.value : data.get('option');
      if (!option || writing.has(q)) return;
      const peers = voteForms.filter((candidate) => candidate.dataset.vote === q);
      writing.add(q);
      const enable = disableControls(peers, `[name="option"], ${submitControls}`);
      setStatus(form, 'Saving vote…');
      try {
        const result = await request('votes', { q, option, turnstile: data.get('cf-turnstile-response') });
        submitted.add(q);
        rememberVote(voter, q);
        for (const other of peers) {
          renderVote(other, result.votes[q]);
          setStatus(other, 'Vote saved.');
        }
      } catch (error) {
        setStatus(form, error.message);
      } finally {
        writing.delete(q);
        enable();
        resetTurnstile(form, data);
      }
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void submit(event.submitter);
    });
    for (const control of form.querySelectorAll('button[type="button"][name="option"]')) {
      control.addEventListener('click', () => void submit(control));
    }
  }

  for (const form of noteForms) {
    form.setAttribute('data-votes-bound', '');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (writing.has(form)) return;
      const data = new FormData(form);
      const at = seconds(String(data.get('at') ?? '').trim());
      if (!Number.isFinite(at)) {
        setStatus(form, 'Enter a time in seconds or m:ss.');
        return;
      }
      writing.add(form);
      const enable = disableControls([form], submitControls);
      setStatus(form, 'Sending note…');
      try {
        await request('notes', { q: form.dataset.note, at, name: data.get('name') ?? '',
          body: data.get('body'), turnstile: data.get('cf-turnstile-response') });
        if (form.elements.body.value === data.get('body')) form.elements.body.value = '';
        setStatus(form, 'Note awaiting approval.');
      } catch (error) {
        setStatus(form, error.message);
      } finally {
        writing.delete(form);
        enable();
        resetTurnstile(form, data);
      }
    });
  }

  const lists = new Map(noteForms.map((form) => [form.querySelector('[data-notes]'), form]));
  lists.delete(null);
  const songFor = (form) => form.dataset.note.split('/')[0];
  const observedSongs = new Set();
  function loadNotes(forms) {
    const songs = [...new Set(forms.map(songFor))].filter((song) => !observedSongs.has(song));
    if (!songs.length) return;
    for (const song of songs) observedSongs.add(song);
    const affected = noteForms.filter((form) => songs.includes(songFor(form)));
    return request(`notes?${new URLSearchParams({ song: songs.join(',') })}`).then(({ notes }) => {
      for (const form of affected) renderNotes(form, notes);
    }).catch(() => {
      for (const form of affected) {
        if (!form.querySelector('[data-vote-status]')?.textContent) setStatus(form, 'Could not load notes.');
      }
    });
  }

  if (lists.size && typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver((entries) => {
      const forms = [];
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        forms.push(lists.get(target));
        observer.unobserve(target);
      }
      void loadNotes(forms);
    }, { rootMargin: '200px' });
    for (const list of lists.keys()) observer.observe(list);
  } else if (lists.size) {
    void loadNotes([...lists.values()]);
  }

  const history = votedQuestions(voter);
  const knownForms = voteForms.filter((form) => history.has(form.dataset.vote));
  if (!knownForms.length) return;
  const q = [...new Set(knownForms.map((form) => form.dataset.vote))].join(',');
  return request(`votes?${new URLSearchParams({ q })}`).then(({ votes }) => {
    for (const form of knownForms) {
      if (!submitted.has(form.dataset.vote) && !writing.has(form.dataset.vote)) renderVote(form, votes[form.dataset.vote]);
    }
  }).catch(() => {
    for (const form of knownForms) {
      if (!writing.has(form.dataset.vote) && !submitted.has(form.dataset.vote) && !form.querySelector('[data-vote-status]')?.textContent) {
        setStatus(form, 'Could not load votes.');
      }
    }
  });
}
