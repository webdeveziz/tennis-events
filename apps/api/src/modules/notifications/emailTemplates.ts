import type { NotificationData, NotificationType } from '@tennis/shared'

/**
 * Тексты писем по типу уведомления. Чистая функция: на вход — тип, данные и
 * адрес приложения, на выход — тема и текст. Без базы и почты, поэтому
 * каждый шаблон проверяется тестом.
 *
 * Письма пока только по-русски: язык пользователя в профиле не хранится.
 * В приложении те же уведомления показываются на выбранном языке — там
 * текст собирает фронтенд через i18n.
 */

export interface EmailContent {
  subject: string
  text: string
}

export interface TemplateContext {
  /** Адрес фронтенда — для ссылок в письме. */
  appUrl: string
  /** Форматирование даты и времени в часовом поясе площадок. */
  formatDateTime(iso: string): string
  formatMoney(kopecks: number): string
}

/** Подпись и ссылка — одинаковые у всех писем. */
const footer = (link: string): string =>
  `\n\nОткрыть: ${link}\n\n—\nTennis Events. Это письмо отправлено автоматически, отвечать на него не нужно.`

export const renderEmail = (
  type: NotificationType,
  data: NotificationData,
  ctx: TemplateContext,
): EmailContent => {
  const title = data.eventTitle ?? 'событие'
  const when = data.eventStartsAt ? ` (${ctx.formatDateTime(data.eventStartsAt)})` : ''
  const event = `«${title}»${when}`
  const bookingLink = data.bookingId
    ? `${ctx.appUrl}/bookings/${data.bookingId}`
    : `${ctx.appUrl}/bookings`
  const eventLink = data.eventId ? `${ctx.appUrl}/events/${data.eventId}` : ctx.appUrl
  const due = data.paymentDueAt ? ctx.formatDateTime(data.paymentDueAt) : null
  const amount = data.amountKopecks !== undefined ? ctx.formatMoney(data.amountKopecks) : null

  switch (type) {
    case 'seat_offered':
      return data.confirmed
        ? {
            subject: `Место освободилось — вы участвуете: ${title}`,
            text: `В событии ${event} освободилось место, и оно ваше: участие бесплатное, место уже закреплено.${footer(bookingLink)}`,
          }
        : {
            subject: `Место освободилось — оплатите до ${due ?? 'конца срока'}: ${title}`,
            text: `В событии ${event} освободилось место, и оно ваше — вы были первым в листе ожидания.\n\nОплатите участие до ${due ?? 'конца срока'}. Если не успеете, место перейдёт следующему в очереди.${footer(bookingLink)}`,
          }

    case 'payment_reminder':
      return {
        subject: `Осталось несколько минут на оплату: ${title}`,
        text: `Место в событии ${event} держится за вами до ${due ?? 'конца срока'}. После этого оно перейдёт следующему в очереди.${footer(bookingLink)}`,
      }

    case 'payment_expired':
      return {
        subject: `Срок оплаты истёк: ${title}`,
        text: `Бронь на событие ${event} не была оплачена вовремя и отменена, место передано следующему в очереди.\n\nЕсли вы всё ещё хотите сыграть — запишитесь снова: получите место, если оно есть, или встанете в лист ожидания.${footer(eventLink)}`,
      }

    case 'booking_cancelled':
      return {
        subject: `Ваша бронь отменена: ${title}`,
        text: `Организатор отменил вашу бронь на событие ${event}.\n\nЕсли вы платили за участие, деньги вернутся полностью, вместе с комиссией.${footer(bookingLink)}`,
      }

    case 'event_cancelled':
      return {
        subject: `Событие отменено: ${title}`,
        text: `Организатор отменил событие ${event}. Ваша бронь отменена.\n\nЕсли вы платили за участие, деньги вернутся полностью, вместе с комиссией.${footer(bookingLink)}`,
      }

    case 'payment_succeeded':
      return {
        subject: `Оплата прошла — место ваше: ${title}`,
        text: `Оплата${amount ? ` ${amount}` : ''} за событие ${event} прошла, место закреплено. До встречи на корте!${footer(bookingLink)}`,
      }

    case 'refund_succeeded':
      return {
        subject: `Деньги возвращены: ${title}`,
        text: `Возврат${amount ? ` ${amount}` : ''} за событие ${event} выполнен. Деньги придут тем же способом, которым вы платили; банку может понадобиться несколько дней.${footer(bookingLink)}`,
      }
  }
}
