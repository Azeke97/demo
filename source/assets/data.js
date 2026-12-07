/* Демо-данные прототипа: источники данных, справочники, форматы. */
window.ProtoData = (() => {
  const SOURCE_TYPES = [
    { value: 'insert', label: 'Заполняется вручную' },
    { value: 'db_read', label: 'Из базы данных' },
    { value: 'db_write', label: 'Ввод для записи в базу данных' },
    { value: 'autoincrement', label: 'Автонумерация' },
  ]

  const DATA_TYPES = [
    { value: 'string', label: 'Текст' },
    { value: 'numeric', label: 'Число' },
    { value: 'date', label: 'Дата' },
  ]

  const FORMATS = {
    numeric: [
      { value: 'number:grouped', label: '1 234 567,89' },
      { value: 'number:plain', label: '1234567.89' },
    ],
    date: [
      { value: 'date:DD.MM.YYYY', label: '07.12.2026' },
      { value: 'date:D MMMM YYYY', label: '7 декабря 2026 г.' },
      { value: 'date:YYYY-MM-DD', label: '2026-12-07' },
    ],
  }

  const SOURCE_TREE = [
    {
      key: 'mkei',
      label: 'Межгосударственный классификатор единиц измерения',
      children: [
        { key: 'mkei.code', label: 'Код МКЕИ' },
        { key: 'mkei.intl', label: 'Международное обозначение МКЕИ' },
        { key: 'mkei.name_ru', label: 'Наименование МКЕИ на русском языке' },
        { key: 'mkei.name_kz', label: 'Наименование МКЕИ на государственном языке' },
      ],
    },
    {
      key: 'document',
      label: 'Документ',
      children: [
        { key: 'document.number', label: 'Номер документа' },
        { key: 'document.created_at', label: 'Дата создания' },
        { key: 'document.author', label: 'Автор документа' },
      ],
    },
    {
      key: 'company',
      label: 'Компания',
      children: [
        { key: 'company.id', label: 'ИД компании' },
        { key: 'company.name_ru', label: 'Наименование компании на русском языке' },
        { key: 'company.name_kz', label: 'Наименование компании на государственном языке' },
        { key: 'company.name_en', label: 'Наименование компании на английском языке' },
        { key: 'company.bin', label: 'БИН' },
        { key: 'company.address', label: 'Юридический адрес' },
        {
          key: 'company.director',
          label: 'Руководитель',
          children: [
            { key: 'company.director.full_name', label: 'ФИО руководителя' },
            { key: 'company.director.position', label: 'Должность руководителя' },
          ],
        },
      ],
    },
    {
      key: 'user',
      label: 'Пользователь',
      children: [
        { key: 'user.full_name', label: 'ФИО' },
        { key: 'user.position', label: 'Должность' },
        { key: 'user.email', label: 'Email' },
        { key: 'user.phone', label: 'Телефон' },
      ],
    },
  ]

  const REFERENCES = [
    { code: 'currency', name: 'Валюты', values: ['KZT — тенге', 'USD — доллар США', 'EUR — евро', 'RUB — рубль'] },
    { code: 'units', name: 'Единицы измерения', values: ['шт.', 'час', 'услуга', 'кг', 'м²'] },
    { code: 'payment', name: 'Способы оплаты', values: ['Безналичный расчёт', 'Наличный расчёт', 'Предоплата 100%', 'Оплата по факту'] },
    { code: 'cities', name: 'Города', values: ['Астана', 'Алматы', 'Шымкент', 'Караганда'] },
  ]

  const DOC_TYPES = ['Договор', 'Акт выполненных работ', 'Счёт на оплату', 'Служебная записка', 'Приказ']

  const findSource = (key, nodes = SOURCE_TREE, trail = []) => {
    for (const node of nodes) {
      const path = [...trail, node.label]
      if (node.key === key) return { node, path }
      if (node.children) {
        const found = findSource(key, node.children, path)
        if (found) return found
      }
    }
    return null
  }

  const sourceLabel = (key) => {
    const found = findSource(key)
    return found ? found.path.join(' → ') : ''
  }

  // Примерные значения из «базы» — для предпросмотра
  const SAMPLE = {
    'mkei.code': '796',
    'mkei.intl': 'PCE',
    'mkei.name_ru': 'Штука',
    'mkei.name_kz': 'Дана',
    'document.number': 'ДОК-2026/0128',
    'document.created_at': '2026-12-07',
    'document.author': 'Иванова А. С.',
    'company.id': '1042',
    'company.name_ru': 'ТОО «Северный ветер»',
    'company.name_kz': '«Солтүстік жел» ЖШС',
    'company.name_en': 'Severny Veter LLP',
    'company.bin': '180840012345',
    'company.address': 'г. Астана, пр. Мангилик Ел, 55',
    'company.director.full_name': 'Ахметов Ерлан Бакытович',
    'company.director.position': 'Директор',
    'user.full_name': 'Иванова Анна Сергеевна',
    'user.position': 'Менеджер по работе с клиентами',
    'user.email': 'a.ivanova@example.com',
    'user.phone': '+7 700 000 00 00',
  }

  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

  const formatValue = (value, type, format) => {
    if (value == null || value === '') return ''
    if (type === 'date') {
      const [y, m, d] = String(value).split('-').map(Number)
      if (!y) return value
      const pad = (n) => String(n).padStart(2, '0')
      if (format === 'date:D MMMM YYYY') return `${d} ${MONTHS[m - 1]} ${y} г.`
      if (format === 'date:YYYY-MM-DD') return `${y}-${pad(m)}-${pad(d)}`
      return `${pad(d)}.${pad(m)}.${y}`
    }
    if (type === 'numeric') {
      const n = Number(String(value).replace(',', '.'))
      if (Number.isNaN(n)) return value
      return format === 'number:plain' ? String(n) : n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
    }
    return value
  }

  return { SOURCE_TYPES, DATA_TYPES, FORMATS, SOURCE_TREE, REFERENCES, DOC_TYPES, SAMPLE, findSource, sourceLabel, formatValue }
})()
