/**
 * HTML «почтового ящика» заглушки — инструмент разработчика, а не часть
 * продукта: в продакшене заглушка почты запрещена. Поэтому текст здесь
 * написан прямо в коде, а не через словари i18n фронтенда.
 */

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

export const renderDevMailbox = (
  mails: ReadonlyArray<{ to: string; subject: string; text: string; sentAt: Date }>,
): string => {
  const items = mails
    .map(
      (mail) => `<article>
  <header><strong>${escapeHtml(mail.subject)}</strong><br>
  <small>кому: ${escapeHtml(mail.to)} · ${mail.sentAt.toLocaleString('ru-RU')}</small></header>
  <pre>${escapeHtml(mail.text)}</pre>
</article>`,
    )
    .join('\n')

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dev-ящик писем</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 760px; margin: 32px auto; padding: 0 16px; }
    .note { color: #8a6d00; background: #fff8db; padding: 8px 12px; border-radius: 6px; }
    article { border: 1px solid #ddd; border-radius: 8px; padding: 12px 16px; margin: 12px 0; }
    pre { white-space: pre-wrap; font-family: inherit; margin: 8px 0 0; }
    small { color: #666; }
  </style>
</head>
<body>
  <p class="note">Заглушка почты: письма никуда не отправлялись. Последние ${mails.length}, свежие сверху.</p>
  ${items || '<p>Писем пока нет.</p>'}
</body>
</html>`
}
