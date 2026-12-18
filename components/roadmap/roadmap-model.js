/* Roadmap page logic, no DOM: filtering, sorting, vote updates and the URL state. Loaded by roadmap.html and the tests. */
(function (global) {
  'use strict';

  var STATUS_LABELS = { idea: 'Idée', planned: 'Prévu', progress: 'En cours', done: 'Terminé' };
  var STATUS_ORDER = ['idea', 'planned', 'progress', 'done'];
  var TABS = ['ideas', 'projects'];
  var SORTS = ['top', 'new'];

  /** Ideas of one status ('' = all, 'open' = everything not done), best first for 'top', newest first for 'new'. */
  function visibleIdeas(ideas, filter) {
    var status = filter.status || '';
    var list = (ideas || []).filter(function (i) {
      if (!status) return true;
      if (status === 'open') return i.status !== 'done';
      return i.status === status;
    });
    list.sort(function (a, b) {
      if (filter.sort === 'new') return b.createdAt - a.createdAt;
      return b.votes - a.votes || b.createdAt - a.createdAt;
    });
    return list;
  }

  /** The count of ideas per status, for the filter chips. */
  function countByStatus(ideas) {
    var out = { all: 0, open: 0, idea: 0, planned: 0, progress: 0, done: 0 };
    (ideas || []).forEach(function (i) {
      out.all += 1;
      if (i.status !== 'done') out.open += 1;
      if (out[i.status] != null) out[i.status] += 1;
    });
    return out;
  }

  /** A vote answer from the server replaces the idea in the list (same id), or the idea is added when new. */
  function withIdea(ideas, idea) {
    var found = false;
    var next = (ideas || []).map(function (i) {
      if (i.id !== idea.id) return i;
      found = true;
      return idea;
    });
    if (!found) next.push(idea);
    return next;
  }

  /** The vote flipped before the server answers: same shape as the server's answer. */
  function flipVote(idea) {
    return Object.assign({}, idea, { voted: !idea.voted, votes: idea.votes + (idea.voted ? -1 : 1) });
  }

  /** Projects split into ongoing (under 100%) and finished, in the order given. */
  function splitProjects(projects) {
    var ongoing = [];
    var finished = [];
    (projects || []).forEach(function (p) { (p.percent >= 100 ? finished : ongoing).push(p); });
    return { ongoing: ongoing, finished: finished };
  }

  /** ?tab=projects&status=planned&sort=new -> a clean state; anything unknown falls back to the default. */
  function readState(search) {
    var q = new URLSearchParams(search || '');
    var tab = q.get('tab');
    var status = q.get('status') || '';
    var sort = q.get('sort');
    return {
      tab: TABS.indexOf(tab) >= 0 ? tab : 'ideas',
      status: status === 'open' || STATUS_ORDER.indexOf(status) >= 0 ? status : '',
      sort: SORTS.indexOf(sort) >= 0 ? sort : 'top',
    };
  }

  /** The inverse: defaults are left out so the plain page keeps a plain address. */
  function writeState(state) {
    var q = new URLSearchParams();
    if (state.tab && state.tab !== 'ideas') q.set('tab', state.tab);
    if (state.status) q.set('status', state.status);
    if (state.sort && state.sort !== 'top') q.set('sort', state.sort);
    var s = q.toString();
    return s ? '?' + s : '';
  }

  /** The roadmap's own keys replaced in an address that may hold other keys (the app's ?section=, Trello's handshake). */
  function writeSearch(search, state) {
    var q = new URLSearchParams(search || '');
    ['tab', 'status', 'sort'].forEach(function (k) { q.delete(k); });
    var own = new URLSearchParams(writeState(state).replace(/^\?/, ''));
    own.forEach(function (v, k) { q.set(k, v); });
    var s = q.toString();
    return s ? '?' + s : '';
  }

  global.RoadmapModel = {
    STATUS_LABELS: STATUS_LABELS,
    STATUS_ORDER: STATUS_ORDER,
    visibleIdeas: visibleIdeas,
    countByStatus: countByStatus,
    withIdea: withIdea,
    flipVote: flipVote,
    splitProjects: splitProjects,
    readState: readState,
    writeState: writeState,
    writeSearch: writeSearch,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.RoadmapModel;
})(typeof window !== 'undefined' ? window : globalThis);
