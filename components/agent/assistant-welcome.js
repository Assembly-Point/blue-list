/*
 * Role: the Assistant page's new conversation screen: a greeting above the message box and a few starting
 * points under it. assistant-welcome.css shows them only while the conversation has no message.
 *
 *   AssistantWelcome.mount(M)  M is the agent UI state, after AssistantChatComposer
 */
(function (global) {
  'use strict';

  var STARTERS = [
    { icon: 'target-arrow', text: 'Quoi faire en premier ?' },
    { icon: 'clock', text: 'Qu’est-ce qui est en retard ?' },
    { icon: 'calendar', text: 'Planifier ma semaine' }
  ];

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function mount(M) {
    var title = el('h2', 'agent-welcome-title', 'Par où commencer ?');
    var list = el('div', 'agent-welcome-list');
    STARTERS.forEach(function (s) {
      var btn = el('button', 'agent-welcome-item');
      btn.type = 'button';
      var icon = el('i', 'ti ti-' + s.icon);
      icon.setAttribute('aria-hidden', 'true');
      btn.appendChild(icon);
      btn.appendChild(el('span', '', s.text));
      btn.addEventListener('click', function () {
        M.input.value = s.text;
        M.input.dispatchEvent(new global.Event('input', { bubbles: true }));
        M.sendBtn.click();
      });
      list.appendChild(btn);
    });
    M.chatPanel.insertBefore(title, M.chatPanel.firstChild);
    M.chatPanel.appendChild(list);
    M.input.placeholder = 'Demander à Blue List';
  }

  global.AssistantWelcome = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
