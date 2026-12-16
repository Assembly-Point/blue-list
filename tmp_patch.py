def sub(f, old, new, count=1):
    s = open(f, encoding='utf-8', newline='').read()
    assert s.count(old) == count, (f, old, s.count(old))
    open(f, 'w', encoding='utf-8', newline='').write(s.replace(old, new))
js = 'components/dashboard/triage-ui.js'
sub(js, "o.icon ? icon(o.icon) : null, h(", "o.icon ? icon(o.icon) : null, o.pie != null ? h('span', { class: 'tri-pie', style: '--p:' + o.pie, 'aria-hidden': 'true' }) : null, h(")
sub(js, "return { id: n, label: n + ' %', title: n + ' %' }; }),", "return { id: n, label: n + ' %', title: n + ' %', pie: n }; }),", 2)
css = 'components/dashboard/triage-ui.css'
sub(css, ".tri-scale--plain.is-done .tri-opt { --tri-c: var(--tp-success); }", ".tri-scale--plain.is-done .tri-opt { --tri-c: var(--tp-success); }\n/* Completion circle of each step, filled to --p percent in the text colour. */\n.tri-pie {\n  box-sizing: border-box;\n  flex: none;\n  width: 12px;\n  height: 12px;\n  border: 1.5px solid currentColor;\n  border-radius: 50%;\n  background: conic-gradient(currentColor calc(var(--p) * 1%), transparent 0);\n}")
sub('CHANGELOG.md', "## 2026-12-16\n", "## 2026-12-16\n- Avancement : chaque bouton (0 à 100 %) a maintenant un cercle rempli selon le pourcentage.\n")
