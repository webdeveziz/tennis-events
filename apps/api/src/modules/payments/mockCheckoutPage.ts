import { kopecksToAmount } from '../../lib/payments/index.js'

/**
 * HTML «платёжной страницы» заглушки.
 *
 * Это инструмент разработчика, а не часть продукта: пользователь его не
 * видит никогда — в продакшене заглушка запрещена. Поэтому текст здесь
 * написан прямо в коде, а не через словари i18n фронтенда.
 */

/** Всё, что попадает в HTML из данных, экранируется — даже в инструменте разработчика. */
const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

export const renderMockCheckout = (checkout: {
  id: string
  status: string
  amountKopecks: number
  description: string
}): string => {
  const action = `/api/payments/mock-checkout/${encodeURIComponent(checkout.id)}`
  const done = checkout.status !== 'pending'

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Заглушка оплаты</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 420px; margin: 48px auto; padding: 0 16px; }
    .note { color: #8a6d00; background: #fff8db; padding: 8px 12px; border-radius: 6px; }
    .sum { font-size: 32px; font-weight: 600; margin: 16px 0; }
    form { display: inline; }
    button { font-size: 16px; padding: 10px 18px; margin-right: 8px; cursor: pointer; }
  </style>
</head>
<body>
  <p class="note">Заглушка платёжного провайдера. Деньги не списываются.</p>
  <p>${escapeHtml(checkout.description)}</p>
  <p class="sum">${kopecksToAmount(checkout.amountKopecks)} ₽</p>
  ${
    done
      ? `<p>Платёж уже обработан: ${escapeHtml(checkout.status)}.</p>`
      : `<form method="post" action="${action}">
    <input type="hidden" name="outcome" value="succeeded">
    <button type="submit">Оплатить</button>
  </form>
  <form method="post" action="${action}">
    <input type="hidden" name="outcome" value="failed">
    <button type="submit">Отказаться</button>
  </form>`
  }
</body>
</html>`
}
