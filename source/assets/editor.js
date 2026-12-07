/* Прототип конструктора шаблона: contenteditable + атомарные «чипы» вместо Tiptap-нод. */
;(() => {
  const D = window.ProtoData
  const STORAGE_KEY = 'doc-template-proto:v1'
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const uid = () => Math.random().toString(36).slice(2, 9)

  const editor = $('#editor')
  const sheet = $('#sheet')
  const panelBody = $('#panelBody')
  const panelFoot = $('#panelFoot')
  const tableToolbar = $('#tableToolbar')
  const fieldRemove = $('#fieldRemove')

  /* ---------------- icons ---------------- */
  const ICONS = {
    bold: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>',
    italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
    underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4M4 20h16"/>',
    alignLeft: '<path d="M21 6H3M15 12H3M17 18H3"/>',
    alignCenter: '<path d="M21 6H3M17 12H7M19 18H5"/>',
    alignRight: '<path d="M21 6H3M21 12H9M21 18H7"/>',
    justify: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    list: '<path d="M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13"/>',
    listOrdered: '<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    indent: '<path d="m3 8 4 4-4 4M21 12H11M21 6H11M21 18H11"/>',
    outdent: '<path d="m7 8-4 4 4 4M21 12H11M21 6H11M21 18H11"/>',
    columns: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>',
    table: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    portrait: '<rect width="12" height="18" x="6" y="3" rx="2"/>',
    landscape: '<rect width="18" height="12" x="3" y="6" rx="2"/>',
    pageBreak: '<path d="M5 3v5h14V3M5 21v-5h14v5M3 12h2M9 12h2M15 12h2M19 12h2"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  }
  const icon = (name) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`
  $$('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)))

  /* ---------------- chips ---------------- */
  const chipText = (a) => {
    if (a.kind === 'reference') return `{Справочник: ${a.refName || 'справочник'}}`
    const label = a.sourceType === 'autoincrement' ? '№' : a.label || 'переменная'
    return `{Переменная: ${label}}`
  }

  const chipHtml = (a) => {
    const attrs = {
      'data-kind': a.kind,
      'data-uid': a.uid || uid(),
      'data-label': a.label || '',
      'data-source-type': a.sourceType || 'insert',
      'data-source': a.source || '',
      'data-type': a.type || 'string',
      'data-format': a.format || '',
      'data-required': a.required ? '1' : '0',
      'data-ref-code': a.refCode || '',
      'data-ref-name': a.refName || '',
    }
    if (a.kind === 'reference') {
      ;['data-label', 'data-source-type', 'data-source', 'data-type', 'data-format', 'data-required'].forEach((k) => delete attrs[k])
    } else {
      delete attrs['data-ref-code']
      delete attrs['data-ref-name']
    }
    attrs.title = chipTitle(a)
    const str = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')
    return `<span class="chip chip--${a.kind}" contenteditable="false" ${str}>${esc(chipText(a))}</span>`
  }

  const chipTitle = (a) => {
    if (a.kind === 'reference') return a.refName ? `Справочник «${a.refName}» — выбор из списка` : 'Справочник не выбран'
    const src = D.SOURCE_TYPES.find((x) => x.value === (a.sourceType || 'insert'))?.label
    if (a.sourceType === 'autoincrement') return 'Номер документа — автонумерация'
    const lines = [a.label || 'Переменная без названия', src + (a.sourceType === 'db_read' && a.source ? `: ${D.sourceLabel(a.source)}` : '')]
    if (a.sourceType !== 'db_read') lines.push(`Тип: ${D.DATA_TYPES.find((t) => t.value === (a.type || 'string'))?.label}${a.required ? ' · обязательное' : ''}`)
    lines.push('Нажмите, чтобы настроить')
    return lines.join('\n')
  }

  const chipAttrs = (el) => ({
    kind: el.dataset.kind,
    uid: el.dataset.uid,
    label: el.dataset.label || '',
    sourceType: el.dataset.sourceType || 'insert',
    source: el.dataset.source || '',
    type: el.dataset.type || 'string',
    format: el.dataset.format || '',
    required: el.dataset.required === '1',
    refCode: el.dataset.refCode || '',
    refName: el.dataset.refName || '',
  })

  const applyChip = (el, a) => {
    const tmp = document.createElement('span')
    tmp.innerHTML = chipHtml({ ...a, uid: el.dataset.uid })
    const fresh = tmp.firstChild
    el.replaceWith(fresh)
    return fresh
  }

  /* ---------------- seed template ---------------- */
  const v = (o) => chipHtml({ kind: 'variable', ...o })
  const r = (code) => {
    const ref = D.REFERENCES.find((x) => x.code === code)
    return chipHtml({ kind: 'reference', refCode: ref.code, refName: ref.name })
  }
  const f = (t) => `<span class="field-box" data-kind="field">${esc(t)}</span>`

  const SEED = {
    name: 'Договор оказания услуг',
    type: 'Договор',
    orientation: 'portrait',
    html: `
<h2 style="text-align: center;">ДОГОВОР ОКАЗАНИЯ УСЛУГ № ${v({ sourceType: 'autoincrement', type: 'numeric' })}</h2>
<p style="text-align: center;">г. ${r('cities')}\t\t\t\t\t${v({ label: 'Дата договора', type: 'date', format: 'date:D MMMM YYYY', required: true })}</p>
<p style="text-align: justify;">\t${v({ label: 'Наименование компании', sourceType: 'db_read', source: 'company.name_ru' })}, БИН ${v({ label: 'БИН', sourceType: 'db_read', source: 'company.bin' })}, в лице ${v({ label: 'ФИО руководителя', sourceType: 'db_read', source: 'company.director.full_name' })}, именуемое в дальнейшем «Исполнитель», с одной стороны, и ${v({ label: 'Наименование заказчика', required: true })}, именуемое в дальнейшем «Заказчик», с другой стороны, заключили настоящий договор о нижеследующем:</p>
<h3>1. Предмет договора</h3>
<p style="text-align: justify;">1.1. Исполнитель обязуется оказать следующие услуги: ${f('опишите состав услуг')}</p>
<table data-align="justify"><tbody>
<tr><th>Наименование услуги</th><th>Количество</th><th>Ед. изм.</th><th>Цена</th></tr>
<tr><td>${f('Услуга')}</td><td>${v({ label: 'Количество', type: 'numeric', format: 'number:grouped', required: true })}</td><td>${r('units')}</td><td>${v({ label: 'Цена за единицу', type: 'numeric', format: 'number:grouped', required: true })}</td></tr>
</tbody></table>
<h3>2. Стоимость и порядок оплаты</h3>
<p style="text-align: justify;">2.1. Общая стоимость услуг составляет ${v({ label: 'Сумма договора', sourceType: 'db_write', type: 'numeric', format: 'number:grouped', required: true })} ${r('currency')}.</p>
<p style="text-align: justify;">2.2. Способ оплаты: ${r('payment')}. Срок оплаты — до ${v({ label: 'Срок оплаты', type: 'date', format: 'date:DD.MM.YYYY' })}.</p>
<div class="page-break" contenteditable="false" data-kind="pagebreak"><span>Разрыв страницы</span></div>
<h3>3. Реквизиты и подписи сторон</h3>
<div class="cols"><div class="col"><p><b>Исполнитель</b></p><p>${v({ label: 'Наименование компании', sourceType: 'db_read', source: 'company.name_ru' })}</p><p>${v({ label: 'Юридический адрес', sourceType: 'db_read', source: 'company.address' })}</p><p>Ответственный: ${v({ label: 'ФИО', sourceType: 'db_read', source: 'user.full_name' })}</p><p>________________ / подпись</p></div><div class="col"><p><b>Заказчик</b></p><p>${v({ label: 'Реквизиты заказчика', required: true })}</p><p>Представитель: ${f('ФИО и должность')}</p><p>________________ / подпись</p></div></div>
`.trim().replace(/>\s*\n\s*</g, '><'),
  }

  /* ---------------- state / persistence ---------------- */
  let savedRange = null
  let selectedChip = null
  let pendingNew = null // чип, вставленный, но ещё ни разу не сохранённый
  let orientation = 'portrait'

  const loadState = () => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || SEED
    } catch {
      return SEED
    }
  }

  const applyState = (s) => {
    $('#tplName').value = s.name || ''
    $('#tplType').value = s.type || ''
    editor.innerHTML = s.html || ''
    setOrientation(s.orientation || 'portrait')
    $('#pageTitle').textContent = s.name ? s.name : 'Новый шаблон'
    closePanel()
    resetHistory()
    markSaved()
  }

  $('#tplType').innerHTML =
    '<option value="">Выберите тип</option>' + D.DOC_TYPES.map((t) => `<option>${esc(t)}</option>`).join('')

  /* ---------------- selection helpers ---------------- */
  document.addEventListener('selectionchange', () => {
    const sel = getSelection()
    if (!sel.rangeCount) return
    const range = sel.getRangeAt(0)
    if (!editor.contains(range.commonAncestorContainer)) return
    savedRange = range.cloneRange()
    refreshToolbarState()
    refreshTableToolbar()
  })

  const restoreRange = () => {
    editor.focus({ preventScroll: true })
    const sel = getSelection()
    sel.removeAllRanges()
    if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
      sel.addRange(savedRange)
    } else {
      const range = document.createRange()
      range.selectNodeContents(editor)
      range.collapse(false)
      sel.addRange(range)
    }
    return sel.getRangeAt(0)
  }

  const placeCaret = (node, offset = 0, after = false) => {
    const range = document.createRange()
    if (after) range.setStartAfter(node)
    else range.setStart(node, offset)
    range.collapse(true)
    const sel = getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
    savedRange = range.cloneRange()
  }

  const insertInline = (html) => {
    const range = restoreRange()
    range.deleteContents()
    const tmp = document.createElement('span')
    tmp.innerHTML = html
    const node = tmp.firstChild
    const space = document.createTextNode(' ')
    range.insertNode(space)
    range.insertNode(node)
    placeCaret(space, 1)
    return node
  }

  // блок верхнего уровня (или внутри колонки/ячейки), после которого вставляем блочные элементы
  const currentBlock = () => {
    const range = restoreRange()
    let node = range.startContainer
    if (node === editor) return editor.childNodes[range.startOffset - 1] || null
    while (node && node.parentNode !== editor) {
      if (node.parentNode?.classList?.contains('col')) break
      node = node.parentNode
    }
    if (node && node.closest && node.closest('td,th')) node = node.closest('table')
    return node
  }

  const insertBlock = (el) => {
    const block = currentBlock()
    const parent = block?.parentNode || editor
    if (block) block.after(el)
    else parent.appendChild(el)
    if (!el.nextElementSibling) {
      const p = document.createElement('p')
      p.innerHTML = '<br>'
      el.after(p)
    }
    // если текущий абзац пустой — убираем его
    if (block && block.nodeType === 1 && block.matches('p') && !block.textContent.trim() && !block.querySelector('.chip')) block.remove()
  }

  /* ---------------- toolbar ---------------- */
  $$('#toolbar button, #tableToolbar button').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()))

  $$('#toolbar [data-cmd]').forEach((btn) =>
    btn.addEventListener('click', () => {
      restoreRange()
      document.execCommand(btn.dataset.cmd, false, null)
      refreshToolbarState()
    })
  )

  const refreshToolbarState = () => {
    $$('#toolbar [data-cmd]').forEach((btn) => {
      let on = false
      try {
        on = document.queryCommandState(btn.dataset.cmd)
      } catch {}
      btn.classList.toggle('is-active', on)
    })
    const node = savedRange?.startContainer
    const el = node?.nodeType === 3 ? node.parentElement : node
    if (el && editor.contains(el)) {
      const size = getComputedStyle(el).fontSize
      const opt = [...$('#fontSize').options].find((o) => o.value === size)
      $('#fontSize').value = opt ? size : ''
    }
  }

  $('#fontSize').addEventListener('change', (e) => {
    const size = e.target.value
    if (!size) return
    const range = restoreRange()
    if (range.collapsed) return toast('Выделите текст, чтобы изменить размер шрифта')
    document.execCommand('fontSize', false, '7')
    $$('font[size="7"]', editor).forEach((font) => {
      const span = document.createElement('span')
      span.style.fontSize = size
      span.append(...font.childNodes)
      font.replaceWith(span)
    })
  })

  const actions = {
    tab() {
      restoreRange()
      document.execCommand('insertText', false, '\t')
    },
    columns() {
      const cols = document.createElement('div')
      cols.className = 'cols'
      cols.innerHTML = '<div class="col"><p><br></p></div><div class="col"><p><br></p></div>'
      insertBlock(cols)
      placeCaret(cols.querySelector('p'), 0)
    },
    table() {
      const table = document.createElement('table')
      table.dataset.align = 'justify'
      table.innerHTML = '<tbody>' + '<tr><td><br></td><td><br></td></tr>'.repeat(2) + '</tbody>'
      insertBlock(table)
      placeCaret(table.querySelector('td'), 0)
      refreshTableToolbar()
    },
    pagebreak() {
      const hr = document.createElement('div')
      hr.className = 'page-break'
      hr.contentEditable = 'false'
      hr.dataset.kind = 'pagebreak'
      hr.innerHTML = '<span>Разрыв страницы</span>'
      insertBlock(hr)
      placeCaret(hr.nextElementSibling, 0)
    },
    orientation() {
      setOrientation(orientation === 'portrait' ? 'landscape' : 'portrait')
      toast(orientation === 'portrait' ? 'Вертикальная ориентация' : 'Горизонтальная ориентация')
    },
    variable(label = '') {
      const chip = insertInline(chipHtml({ kind: 'variable', label, required: false }))
      pendingNew = chip
      selectChip(chip)
      setTimeout(() => $('#fLabel')?.focus(), 0)
    },
    reference() {
      const chip = insertInline(chipHtml({ kind: 'reference' }))
      pendingNew = chip
      selectChip(chip)
    },
    field() {
      const range = restoreRange()
      const text = range.collapsed ? 'Введите текст' : range.toString()
      const node = insertInline(f(text))
      const inner = document.createRange()
      inner.selectNodeContents(node)
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(inner)
      savedRange = inner.cloneRange()
      renderOverview()
    },
  }

  $$('#toolbar [data-action]').forEach((btn) => btn.addEventListener('click', () => actions[btn.dataset.action]()))

  const setOrientation = (o) => {
    orientation = o
    sheet.classList.toggle('is-landscape', o === 'landscape')
    const btn = $('#orientationBtn')
    btn.innerHTML = icon(o === 'landscape' ? 'landscape' : 'portrait')
    btn.title = o === 'landscape' ? 'Ориентация: горизонтальная' : 'Ориентация: вертикальная'
    updateStatus()
  }

  editor.addEventListener('keydown', (e) => {
    if (e.key === '{' && !e.ctrlKey && !e.metaKey && !e.isComposing) {
      e.preventDefault()
      openQuick()
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      const cell = getSelection().anchorNode?.parentElement?.closest('td,th')
      if (cell && !e.shiftKey) {
        const cells = $$('td,th', cell.closest('table'))
        const next = cells[cells.indexOf(cell) + 1]
        if (next) return placeCaret(next, 0)
      }
      document.execCommand(e.shiftKey ? 'outdent' : 'insertText', false, e.shiftKey ? null : '\t')
    }
  })

  // «{» открывает быструю вставку (beforeinput надёжнее keydown для любых раскладок)
  editor.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'insertText' && e.data === '{') {
      e.preventDefault()
      openQuick()
    }
  })

  editor.addEventListener('paste', (e) => {
    e.preventDefault()
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
  })

  /* ---------------- table toolbar ---------------- */
  let currentCell = null

  const refreshTableToolbar = () => {
    const node = savedRange?.startContainer
    const el = node?.nodeType === 3 ? node.parentElement : node
    const cell = el?.closest?.('td,th')
    $$('.is-current', editor).forEach((c) => c !== cell && c.classList.remove('is-current'))
    currentCell = cell && editor.contains(cell) ? cell : null
    tableToolbar.hidden = !currentCell
    if (!currentCell) return
    currentCell.classList.add('is-current')
    const table = currentCell.closest('table')
    const align = table.dataset.align || 'justify'
    $$('[data-toggle]', tableToolbar).forEach((b) => {
      const k = b.dataset.table
      b.classList.toggle(
        'is-active',
        k === 'header' ? !!table.rows[0]?.querySelector('th') : k === (align === 'left' ? 'alignLeft' : align === 'right' ? 'alignRight' : 'justify')
      )
    })
  }

  const colCount = (table) => Math.max(...[...table.rows].map((r) => [...r.cells].reduce((n, c) => n + c.colSpan, 0)))
  const newCell = (tag = 'td') => {
    const c = document.createElement(tag)
    c.innerHTML = '<br>'
    return c
  }

  const tableOps = {
    rowAbove: (cell, row, table) => {
      const tr = document.createElement('tr')
      for (let i = 0; i < colCount(table); i++) tr.append(newCell())
      row.before(tr)
    },
    rowBelow: (cell, row, table) => {
      const tr = document.createElement('tr')
      for (let i = 0; i < colCount(table); i++) tr.append(newCell())
      row.after(tr)
      return tr.cells[0]
    },
    colLeft: (cell, row, table) => {
      const idx = cell.cellIndex
      ;[...table.rows].forEach((r) => {
        const ref = r.cells[Math.min(idx, r.cells.length - 1)]
        ref.before(newCell(ref.tagName.toLowerCase()))
      })
    },
    colRight: (cell, row, table) => {
      const idx = cell.cellIndex
      ;[...table.rows].forEach((r) => {
        const ref = r.cells[Math.min(idx, r.cells.length - 1)]
        ref.after(newCell(ref.tagName.toLowerCase()))
      })
    },
    rowDelete: (cell, row, table) => {
      if (table.rows.length === 1) return tableOps.delete(cell, row, table)
      const next = row.nextElementSibling || row.previousElementSibling
      row.remove()
      return next.cells[0]
    },
    colDelete: (cell, row, table) => {
      const idx = cell.cellIndex
      ;[...table.rows].forEach((r) => r.cells[Math.min(idx, r.cells.length - 1)]?.remove())
      if (!table.rows[0]?.cells.length) return tableOps.delete(cell, row, table)
      return table.rows[0].cells[Math.max(0, idx - 1)]
    },
    header: (cell, row, table) => {
      const first = table.rows[0]
      const toTh = !first.querySelector('th')
      ;[...first.cells].forEach((c) => {
        const n = document.createElement(toTh ? 'th' : 'td')
        n.colSpan = c.colSpan
        n.append(...c.childNodes)
        c.replaceWith(n)
      })
      return table.rows[0].cells[0]
    },
    merge: (cell) => {
      const next = cell.nextElementSibling
      if (!next) return toast('Справа нет ячейки для объединения', 'error'), cell
      if (next.textContent.trim() || next.querySelector('.chip')) {
        if (!cell.textContent.trim()) cell.innerHTML = ''
        cell.append(' ', ...next.childNodes)
      }
      cell.colSpan += next.colSpan
      next.remove()
      return cell
    },
    alignLeft: (cell, row, table) => ((table.dataset.align = 'left'), cell),
    alignRight: (cell, row, table) => ((table.dataset.align = 'right'), cell),
    justify: (cell, row, table) => ((table.dataset.align = 'justify'), cell),
    delete: (cell, row, table) => {
      const after = table.nextElementSibling
      table.remove()
      tableToolbar.hidden = true
      currentCell = null
      if (after) placeCaret(after, 0)
      return null
    },
  }

  $$('[data-table]', tableToolbar).forEach((btn) =>
    btn.addEventListener('click', () => {
      if (!currentCell) return
      const cell = currentCell
      const focus = tableOps[btn.dataset.table](cell, cell.parentElement, cell.closest('table'))
      const target = focus === undefined ? cell : focus
      if (target && target.isConnected) {
        editor.focus({ preventScroll: true })
        placeCaret(target, 0)
      }
      refreshTableToolbar()
      renderOverview()
    })
  )

  /* ---------------- editable field remove button ---------------- */
  let hoveredField = null
  const canvas = $('.canvas')
  editor.addEventListener('mouseover', (e) => {
    const field = e.target.closest('.field-box')
    if (!field) return
    hoveredField = field
    const rects = field.getClientRects()
    const last = rects[rects.length - 1]
    const base = canvas.getBoundingClientRect()
    fieldRemove.style.left = `${last.right - base.left - 4}px`
    fieldRemove.style.top = `${last.top - base.top - 14}px`
    fieldRemove.hidden = false
  })
  canvas.addEventListener('mouseleave', () => (fieldRemove.hidden = true))
  editor.addEventListener('mouseout', (e) => {
    if (e.relatedTarget === fieldRemove || e.relatedTarget?.closest?.('.field-box') === hoveredField) return
    fieldRemove.hidden = true
  })
  fieldRemove.addEventListener('mousedown', (e) => e.preventDefault())
  fieldRemove.addEventListener('click', () => {
    hoveredField?.remove()
    hoveredField = null
    fieldRemove.hidden = true
    renderOverview()
  })

  /* ---------------- chip selection & panel ---------------- */
  editor.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip')
    if (chip) {
      e.preventDefault()
      selectChip(chip)
    }
  })

  const selectChip = (chip) => {
    if (selectedChip && selectedChip !== chip) {
      discardPending()
      selectedChip?.classList.remove('is-selected')
    }
    selectedChip = chip
    chip.classList.add('is-selected')
    if (chip.dataset.kind === 'variable') renderVariableForm(chipAttrs(chip))
    else renderReferenceForm(chipAttrs(chip))
  }

  const discardPending = () => {
    if (pendingNew && pendingNew.isConnected) {
      const next = pendingNew.nextSibling
      if (next?.nodeType === 3 && next.data === ' ') next.remove()
      pendingNew.remove()
    }
    pendingNew = null
  }

  const closePanel = () => {
    discardPending()
    selectedChip?.classList.remove('is-selected')
    selectedChip = null
    renderOverview()
  }

  $('#panelClose').addEventListener('click', closePanel)
  document.addEventListener('keydown', (e) => e.key === 'Escape' && quick.hidden && selectedChip && closePanel())

  const setPanelMode = (title, withFoot) => {
    $('#panelTitle').textContent = title
    $('#panelClose').hidden = !withFoot
    panelFoot.hidden = !withFoot
  }

  const fieldLabel = (el) => {
    if (el.dataset.kind === 'reference') return el.dataset.refName || 'Справочник не выбран'
    if (el.dataset.kind === 'field') return el.textContent.trim() || 'Поле для ввода'
    if (el.dataset.sourceType === 'autoincrement') return 'Номер (автонумерация)'
    return el.dataset.label || 'Без названия'
  }

  const fieldMeta = (el) => {
    const k = el.dataset.kind
    if (k === 'reference') return 'Справочник · выбор из списка'
    if (k === 'field') return 'Поле для ввода · свободный текст'
    const src = D.SOURCE_TYPES.find((s) => s.value === el.dataset.sourceType)?.label
    const type = D.DATA_TYPES.find((t) => t.value === el.dataset.type)?.label
    if (el.dataset.sourceType === 'db_read') return `${src} · ${D.sourceLabel(el.dataset.source) || 'источник не выбран'}`
    if (el.dataset.sourceType === 'autoincrement') return src
    return `${src} · ${type}`
  }

  const renderOverview = () => {
    if (selectedChip || mode === 'preview') return
    setPanelMode('Структура шаблона', false)
    const items = $$('.chip, .field-box', editor)
    const count = (k) => items.filter((i) => i.dataset.kind === k).length
    const required = items.filter((i) => i.dataset.required === '1').length

    panelBody.innerHTML = `
      <p class="hint">Все динамические элементы шаблона. Нажмите на элемент, чтобы найти его на листе и отредактировать.</p>
      <div class="tip"><kbd>{</kbd> в тексте — быстрая вставка поля или повтор уже добавленного</div>
      <div class="stats">
        <div class="stat stat--var"><b>${count('variable')}</b><span>переменных</span></div>
        <div class="stat stat--ref"><b>${count('reference')}</b><span>справочников</span></div>
        <div class="stat stat--field"><b>${count('field')}</b><span>полей ввода</span></div>
      </div>
      ${required ? `<p class="hint">Обязательных для заполнения: <b>${required}</b></p>` : ''}
      ${
        items.length
          ? `<ul class="outline">${items
              .map(
                (el, i) => `<li><button type="button" data-idx="${i}">
                  <span class="o-dot o-dot--${el.dataset.kind}"></span>
                  <span><span class="o-name">${esc(fieldLabel(el))}${el.dataset.required === '1' ? ' <i>*</i>' : ''}</span>
                  <span class="o-meta">${esc(fieldMeta(el))}</span></span>
                </button></li>`
              )
              .join('')}</ul>`
          : `<div class="empty">Пока нет динамических полей.<br>Используйте кнопки «Переменная», «Справочник» и «Поле для ввода» на панели инструментов.</div>`
      }`

    $$('.outline button', panelBody).forEach((b) => {
      const target = items[+b.dataset.idx]
      b.addEventListener('mouseenter', () => target.classList.add('is-hover'))
      b.addEventListener('mouseleave', () => target.classList.remove('is-hover'))
    })
    $$('.outline button', panelBody).forEach((b) =>
      b.addEventListener('click', () => {
        const el = items[+b.dataset.idx]
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el.classList.remove('is-flash')
        void el.offsetWidth
        el.classList.add('is-flash')
        if (el.classList.contains('chip')) selectChip(el)
        else {
          const range = document.createRange()
          range.selectNodeContents(el)
          editor.focus({ preventScroll: true })
          getSelection().removeAllRanges()
          getSelection().addRange(range)
        }
      })
    )
  }

  let overviewTimer
  new MutationObserver(() => {
    clearTimeout(overviewTimer)
    overviewTimer = setTimeout(() => {
      if (selectedChip && !selectedChip.isConnected) {
        selectedChip = null
        pendingNew = null
      }
      renderOverview()
      updateStatus()
    }, 120)
    scheduleSnapshot()
  }).observe(editor, { childList: true, subtree: true, characterData: true })

  /* ---------- variable form ---------- */
  const options = (list, value) =>
    list.map((o) => `<option value="${esc(o.value)}" ${o.value === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')

  const renderTree = (nodes, picked, openKeys) =>
    `<ul>${nodes
      .map((n) =>
        n.children
          ? `<li class="${openKeys.has(n.key) ? 'is-open' : ''}" data-key="${n.key}">
               <button type="button" class="t-group" data-group="${n.key}"><span class="t-caret">▸</span>${esc(n.label)}</button>
               ${openKeys.has(n.key) ? renderTree(n.children, picked, openKeys) : ''}
             </li>`
          : `<li><button type="button" class="t-leaf ${picked === n.key ? 'is-picked' : ''}" data-leaf="${n.key}"><span class="t-caret"></span>${esc(n.label)}</button></li>`
      )
      .join('')}</ul>`

  const renderVariableForm = (attrs) => {
    setPanelMode('Переменная', true)
    const state = { ...attrs }
    const openKeys = new Set()
    if (state.source) {
      const parts = state.source.split('.')
      parts.slice(0, -1).forEach((_, i) => openKeys.add(parts.slice(0, i + 1).join('.')))
    }

    const draw = () => {
      const isDb = state.sourceType === 'db_read'
      const isAuto = state.sourceType === 'autoincrement'
      const formats = D.FORMATS[state.type]
      panelBody.innerHTML = `
        <label class="field-group">
          <span class="field-label">Название переменной</span>
          <input class="input" id="fLabel" value="${esc(state.label)}" placeholder="Например, Дата договора" ${isAuto ? 'disabled' : ''} />
          <span class="error-text" id="fLabelErr" hidden>Укажите название переменной</span>
        </label>
        <label class="field-group">
          <span class="field-label">Источник значения</span>
          <select class="input" id="fSourceType">${options(D.SOURCE_TYPES, state.sourceType)}</select>
        </label>
        ${
          isDb
            ? `<div class="field-group">
                 <span class="field-label">Источник данных</span>
                 <div class="tree" id="fTree">${renderTree(D.SOURCE_TREE, state.source, openKeys)}</div>
                 ${
                   state.source
                     ? `<div class="picked">Выбрано: <b>${esc(D.sourceLabel(state.source))}</b></div>`
                     : `<span class="error-text" id="fSourceErr" hidden>Выберите поле источника данных</span>`
                 }
               </div>`
            : ''
        }
        ${
          isAuto
            ? `<div class="note">Номер присваивается автоматически при создании документа и увеличивается на 1 для каждого нового документа по этому шаблону.</div>`
            : `<label class="field-group">
                 <span class="field-label">Тип данных</span>
                 <select class="input" id="fType">${options(D.DATA_TYPES, state.type)}</select>
               </label>
               ${
                 formats && state.sourceType !== 'db_write'
                   ? `<label class="field-group">
                        <span class="field-label">Формат данных</span>
                        <select class="input" id="fFormat">${options(formats, state.format)}</select>
                      </label>`
                   : ''
               }
               ${
                 isDb
                   ? `<div class="note">Значение подставляется из базы данных автоматически, пользователь его не редактирует.</div>`
                   : `<label class="check"><input type="checkbox" id="fRequired" ${state.required ? 'checked' : ''}/><span class="check__box"></span><span>Обязательное поле</span></label>
                      ${state.sourceType === 'db_write' ? `<div class="note">Введённое пользователем значение будет записано в базу данных.</div>` : ''}`
               }`
        }`

      $('#fLabel').addEventListener('input', (e) => {
        state.label = e.target.value
        e.target.classList.remove('is-invalid')
        $('#fLabelErr').hidden = true
      })
      $('#fLabel').addEventListener('keydown', (e) => e.key === 'Enter' && save())
      $('#fSourceType').addEventListener('change', (e) => {
        state.sourceType = e.target.value
        if (state.sourceType !== 'db_read') state.source = ''
        if (state.sourceType === 'autoincrement') state.type = 'numeric'
        draw()
      })
      $('#fType')?.addEventListener('change', (e) => {
        state.type = e.target.value
        state.format = D.FORMATS[state.type]?.[0]?.value || ''
        draw()
      })
      $('#fFormat')?.addEventListener('change', (e) => (state.format = e.target.value))
      $('#fRequired')?.addEventListener('change', (e) => (state.required = e.target.checked))
      $('#fTree')?.addEventListener('click', (e) => {
        const g = e.target.closest('[data-group]')
        const leaf = e.target.closest('[data-leaf]')
        const scroll = $('#fTree').scrollTop
        if (g) openKeys.has(g.dataset.group) ? openKeys.delete(g.dataset.group) : openKeys.add(g.dataset.group)
        if (leaf) {
          state.source = leaf.dataset.leaf
          const found = D.findSource(state.source)
          if (!state.label.trim()) state.label = found.node.label
          if (/дата/i.test(found.node.label)) state.type = 'date'
        }
        draw()
        $('#fTree').scrollTop = scroll
      })
      if (!state.format && D.FORMATS[state.type]) state.format = D.FORMATS[state.type][0].value
    }

    const save = () => {
      let ok = true
      if (state.sourceType !== 'autoincrement' && !state.label.trim()) {
        $('#fLabel').classList.add('is-invalid')
        $('#fLabelErr').hidden = false
        ok = false
      }
      if (state.sourceType === 'db_read' && !state.source) {
        $('#fSourceErr').hidden = false
        ok = false
      }
      if (!ok) return
      if (state.sourceType === 'db_read' || state.sourceType === 'autoincrement') state.required = false
      if (!D.FORMATS[state.type] || state.sourceType === 'db_write') state.format = ''
      const fresh = applyChip(selectedChip, state)
      pendingNew = null
      selectedChip = null
      toast(`Переменная «${state.sourceType === 'autoincrement' ? '№' : state.label}» сохранена`)
      flash(fresh)
      renderOverview()
    }

    bindFoot(save)
    draw()
  }

  /* ---------- reference form ---------- */
  const renderReferenceForm = (attrs) => {
    setPanelMode('Справочник', true)
    let code = attrs.refCode

    const draw = () => {
      const ref = D.REFERENCES.find((x) => x.code === code)
      panelBody.innerHTML = `
        <label class="field-group">
          <span class="field-label">Выберите справочник</span>
          <select class="input" id="rSelect">
            <option value="">— не выбран —</option>
            ${D.REFERENCES.map((x) => `<option value="${x.code}" ${x.code === code ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
          </select>
          <span class="error-text" id="rErr" hidden>Выберите справочник</span>
        </label>
        ${
          ref
            ? `<div class="field-group"><span class="section-label">Значения справочника</span>
                 <div class="values">${ref.values.map((x) => `<span>${esc(x)}</span>`).join('')}</div></div>`
            : ''
        }
        <div class="note">При заполнении документа пользователь выберет одно значение из этого справочника. Поле всегда обязательно.</div>`
      $('#rSelect').addEventListener('change', (e) => {
        code = e.target.value
        draw()
      })
    }

    const save = () => {
      const ref = D.REFERENCES.find((x) => x.code === code)
      if (!ref) {
        $('#rErr').hidden = false
        return
      }
      const fresh = applyChip(selectedChip, { kind: 'reference', refCode: ref.code, refName: ref.name })
      pendingNew = null
      selectedChip = null
      toast(`Справочник «${ref.name}» добавлен`)
      flash(fresh)
      renderOverview()
    }

    bindFoot(save)
    draw()
  }

  const bindFoot = (save) => {
    $('#panelSave').onclick = save
    $('#panelRemove').onclick = () => {
      const chip = selectedChip
      selectedChip = null
      pendingNew = null
      const next = chip.nextSibling
      if (next?.nodeType === 3 && next.data === ' ') next.remove()
      chip.remove()
      toast('Элемент удалён из шаблона')
      renderOverview()
    }
  }

  const flash = (el) => {
    el.classList.add('is-flash')
    setTimeout(() => el.classList.remove('is-flash'), 900)
  }

  /* ---------------- save / reset ---------------- */
  const serialize = () => {
    const clone = editor.cloneNode(true)
    $$('.is-selected, .is-current, .is-flash, .is-hover', clone).forEach((el) => el.classList.remove('is-selected', 'is-current', 'is-flash', 'is-hover'))
    $$('[class=""]', clone).forEach((el) => el.removeAttribute('class'))
    return clone.innerHTML
  }

  $('#saveBtn').addEventListener('click', () => {
    const name = $('#tplName')
    const type = $('#tplType')
    const missing = []
    ;[name, type].forEach((el) => el.classList.toggle('is-invalid', !el.value.trim()))
    if (!name.value.trim()) missing.push('наименование')
    if (!type.value) missing.push('тип документа')
    if (missing.length) return toast(`Заполните: ${missing.join(', ')}`, 'error')
    if (!$$('.chip, .field-box', editor).length) return toast('Добавьте в шаблон хотя бы одно динамическое поле', 'error')
    const unset = $$('.chip--reference', editor).filter((c) => !c.dataset.refCode)
    if (unset.length) return toast('Есть справочник без выбранного значения', 'error')

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(currentData())
    )
    $('#pageTitle').textContent = name.value.trim()
    markSaved()
    toast('Шаблон сохранён')
  })
  ;['#tplName', '#tplType'].forEach((s) =>
    $(s).addEventListener('input', (e) => {
      e.target.classList.remove('is-invalid')
      updateStatus()
    })
  )
  $('#tplType').addEventListener('change', updateStatus)

  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('Вернуть пример шаблона? Несохранённые изменения пропадут.')) return
    localStorage.removeItem(STORAGE_KEY)
    applyState(SEED)
    toast('Загружен пример шаблона')
  })

  $('#clearBtn').addEventListener('click', () => {
    if (!confirm('Очистить лист? Будет удалено всё содержимое шаблона.')) return
    selectedChip = null
    pendingNew = null
    editor.innerHTML = '<p><br></p>'
    renderOverview()
  })

  /* ---------------- save status ---------------- */
  const currentData = () => ({
    name: $('#tplName').value.trim(),
    type: $('#tplType').value,
    orientation,
    html: serialize(),
  })
  let savedJson = ''
  let isDirty = false

  function markSaved() {
    savedJson = JSON.stringify(currentData())
    updateStatus()
  }

  function updateStatus() {
    if (!savedJson) return
    isDirty = JSON.stringify(currentData()) !== savedJson
    const el = $('#saveStatus')
    el.classList.toggle('is-dirty', isDirty)
    $('.status__text', el).textContent = isDirty ? 'Есть несохранённые изменения' : 'Все изменения сохранены'
  }

  window.addEventListener('beforeunload', (e) => {
    if (!isDirty) return
    e.preventDefault()
    e.returnValue = ''
  })

  /* ---------------- undo / redo (снимки содержимого) ---------------- */
  let history = []
  let historyIdx = -1
  let snapTimer = null

  function resetHistory() {
    clearTimeout(snapTimer)
    snapTimer = null
    history = [serialize()]
    historyIdx = 0
    refreshHistoryButtons()
  }

  function pushSnapshot() {
    snapTimer = null
    const html = serialize()
    if (html === history[historyIdx]) return
    history = history.slice(0, historyIdx + 1)
    history.push(html)
    if (history.length > 100) history.shift()
    historyIdx = history.length - 1
    refreshHistoryButtons()
  }

  function scheduleSnapshot() {
    if (historyIdx < 0) return
    clearTimeout(snapTimer)
    snapTimer = setTimeout(pushSnapshot, 400)
  }

  function refreshHistoryButtons() {
    $('[data-history="undo"]').disabled = historyIdx <= 0
    $('[data-history="redo"]').disabled = historyIdx >= history.length - 1
  }

  const travel = (step) => {
    if (snapTimer) {
      clearTimeout(snapTimer)
      pushSnapshot()
    }
    const next = historyIdx + step
    if (next < 0 || next >= history.length) return
    historyIdx = next
    selectedChip = null
    pendingNew = null
    savedRange = null
    editor.innerHTML = history[historyIdx]
    tableToolbar.hidden = true
    refreshHistoryButtons()
    renderOverview()
  }

  $$('[data-history]').forEach((b) => {
    b.addEventListener('mousedown', (e) => e.preventDefault())
    b.addEventListener('click', () => travel(b.dataset.history === 'undo' ? -1 : 1))
  })

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    if (!mod) return
    const key = e.key.toLowerCase()
    if (key === 's' || key === 'ы') {
      e.preventDefault()
      $('#saveBtn').click()
      return
    }
    const inForm = e.target.closest?.('input, select, textarea') && !editor.contains(e.target)
    if (inForm || mode === 'preview') return
    if ((key === 'z' || key === 'я') && !e.shiftKey) {
      e.preventDefault()
      travel(-1)
    } else if (((key === 'z' || key === 'я') && e.shiftKey) || key === 'y' || key === 'н') {
      e.preventDefault()
      travel(1)
    }
  })

  /* ---------------- quick insert by «{» ---------------- */
  const quick = $('#quick')
  const quickSearch = $('#quickSearch')
  const quickList = $('#quickList')
  let quickItems = []
  let quickActive = 0

  const existingItems = () => {
    const seen = new Set()
    const res = []
    $$('.chip', editor).forEach((c) => {
      const a = chipAttrs(c)
      if (a.kind === 'variable' && !a.label && a.sourceType !== 'autoincrement') return
      if (a.kind === 'reference' && !a.refCode) return
      const key = a.kind === 'reference' ? `r:${a.refCode}` : `v:${a.label}|${a.sourceType}|${a.source}`
      if (seen.has(key)) return
      seen.add(key)
      res.push({
        group: 'Уже в шаблоне',
        kind: a.kind,
        label: a.kind === 'reference' ? a.refName : a.sourceType === 'autoincrement' ? 'Номер (автонумерация)' : a.label,
        meta: a.kind === 'reference' ? 'Справочник' : D.SOURCE_TYPES.find((x) => x.value === a.sourceType)?.label,
        run: () => {
          const { uid: _, ...rest } = a
          const chip = insertInline(chipHtml(rest))
          flash(chip)
        },
      })
    })
    return res
  }

  const drawQuick = () => {
    const q = quickSearch.value.trim().toLowerCase()
    const create = [
      { group: 'Создать', kind: 'variable', label: q ? `Новая переменная «${quickSearch.value.trim()}»` : 'Новая переменная', meta: 'Откроются настройки', run: () => actions.variable(quickSearch.value.trim()) },
      { group: 'Создать', kind: 'reference', label: 'Справочник', meta: 'Выбор из списка', run: () => actions.reference() },
      { group: 'Создать', kind: 'field', label: 'Поле для ввода', meta: 'Свободный текст', run: () => actions.field() },
    ]
    const existing = existingItems().filter((i) => !q || i.label.toLowerCase().includes(q))
    quickItems = [...existing, ...create.filter((i) => !q || i.kind === 'variable' || i.label.toLowerCase().includes(q))]
    quickActive = Math.min(quickActive, quickItems.length - 1)
    let lastGroup = ''
    quickList.innerHTML = quickItems
      .map((it, i) => {
        const head = it.group !== lastGroup ? `<div class="quick__group">${it.group}</div>` : ''
        lastGroup = it.group
        return `${head}<button type="button" class="quick__item ${i === quickActive ? 'is-active' : ''}" data-i="${i}">
          <span class="o-dot o-dot--${it.kind}"></span><span><span class="quick__label">${esc(it.label)}</span><span class="quick__meta">${esc(it.meta || '')}</span></span></button>`
      })
      .join('')
    quickList.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
  }

  function openQuick() {
    const range = getSelection().getRangeAt(0)
    savedRange = range.cloneRange()
    let rect = range.getBoundingClientRect()
    if (!rect.width && !rect.height) {
      const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement
      rect = node.getBoundingClientRect()
    }
    quick.hidden = false
    const top = Math.min(rect.bottom + 6, window.innerHeight - quick.offsetHeight - 12)
    quick.style.left = `${Math.min(rect.left, window.innerWidth - quick.offsetWidth - 12)}px`
    quick.style.top = `${Math.max(12, top)}px`
    quickSearch.value = ''
    quickActive = 0
    drawQuick()
    quickSearch.focus()
  }

  const closeQuick = (restore = true) => {
    if (quick.hidden) return
    quick.hidden = true
    if (restore) restoreRange()
  }

  const runQuick = (i) => {
    const it = quickItems[i]
    if (!it) return
    closeQuick(false)
    it.run()
  }

  quickSearch.addEventListener('input', () => {
    quickActive = 0
    drawQuick()
  })
  quickSearch.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      quickActive = (quickActive + (e.key === 'ArrowDown' ? 1 : -1) + quickItems.length) % quickItems.length
      drawQuick()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      runQuick(quickActive)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeQuick()
    }
  })
  quickList.addEventListener('mousedown', (e) => e.preventDefault())
  quickList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]')
    if (b) runQuick(+b.dataset.i)
  })
  document.addEventListener('mousedown', (e) => {
    if (!quick.hidden && !quick.contains(e.target)) closeQuick(false)
  })

  /* ---------------- preview mode ---------------- */
  const preview = $('#preview')
  let mode = 'edit'

  const renderPreview = () => {
    preview.innerHTML = serialize()
    preview.className = `preview ${editor.className.replace('editor', '')}`
    $$('[contenteditable]', preview).forEach((el) => el.removeAttribute('contenteditable'))
    let auto = 0
    let manual = 0
    let required = 0
    $$('.chip--variable', preview).forEach((ch) => {
      const a = chipAttrs(ch)
      const span = document.createElement('span')
      if (a.sourceType === 'db_read') {
        span.className = 'pv-auto'
        span.textContent = D.formatValue(D.SAMPLE[a.source], a.type, a.format) || a.label
        span.title = `Из базы данных: ${D.sourceLabel(a.source)}`
        auto++
      } else if (a.sourceType === 'autoincrement') {
        span.className = 'pv-auto'
        span.textContent = '000128'
        span.title = 'Автонумерация'
        auto++
      } else {
        span.className = `pv-input pv-input--${a.type}`
        span.textContent = a.label
        if (a.required) {
          span.classList.add('is-required')
          required++
        }
        span.title = `${a.label}: заполняет пользователь`
        manual++
      }
      ch.replaceWith(span)
    })
    $$('.chip--reference', preview).forEach((ch) => {
      const span = document.createElement('span')
      span.className = 'pv-select'
      span.textContent = ch.dataset.refName || 'Справочник'
      span.title = 'Пользователь выберет значение из справочника'
      ch.replaceWith(span)
      manual++
      required++
    })
    $$('.field-box', preview).forEach((el) => {
      el.className = 'pv-field'
      manual++
    })
    return { auto, manual, required }
  }

  const renderPreviewPanel = (stats) => {
    setPanelMode('Предпросмотр', false)
    panelBody.innerHTML = `
      <p class="hint">Так документ увидит пользователь при заполнении. Значения из базы данных показаны на примере.</p>
      <div class="stats stats--2">
        <div class="stat"><b>${stats.manual}</b><span>заполнит пользователь</span></div>
        <div class="stat"><b>${stats.auto}</b><span>подставится автоматически</span></div>
      </div>
      <div class="legend">
        <div><span class="pv-auto">ТОО «Пример»</span> значение из базы данных или автонумерация</div>
        <div><span class="pv-input">Название</span> поле, которое заполняет пользователь</div>
        <div><span class="pv-input is-required">Название</span> обязательное поле</div>
        <div><span class="pv-select">Справочник</span> выбор значения из справочника</div>
        <div><span class="pv-field">Текст</span> редактируемый фрагмент текста</div>
      </div>
      <button class="btn btn--ghost" type="button" id="backToEdit">← Вернуться к редактированию</button>`
    $('#backToEdit').addEventListener('click', () => setMode('edit'))
  }

  const setMode = (m) => {
    mode = m
    closeQuick(false)
    if (m === 'preview') {
      if (selectedChip) closePanel()
      const stats = renderPreview()
      renderPreviewPanel(stats)
    } else {
      renderOverview()
    }
    document.body.classList.toggle('is-preview', m === 'preview')
    editor.hidden = m === 'preview'
    preview.hidden = m !== 'preview'
    $$('.seg__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === m))
  }

  $$('.seg__btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)))

  /* ---------------- toast ---------------- */
  function toast(msg, type) {
    const el = document.createElement('div')
    el.className = `toast ${type === 'error' ? 'toast--error' : ''}`
    el.textContent = msg
    $('#toasts').append(el)
    setTimeout(() => el.remove(), 2600)
  }

  applyState(loadState())
})()
