-- Срок оплаты брони: до какого момента бронь pending должна быть оплачена.
ALTER TABLE "Booking" ADD COLUMN     "paymentDueAt" TIMESTAMPTZ(3);

-- Поиск просроченных броней раз в минуту.
CREATE INDEX "Booking_status_paymentDueAt_idx" ON "Booking"("status", "paymentDueAt");

-- Уже существующим неоплаченным броням — свежие 30 минут от момента
-- миграции, но не позже начала события. Без этого все они истекли бы при
-- первой же проверке после деплоя: люди записались, когда срока не было,
-- и не должны терять место из-за того, что правило появилось задним числом.
UPDATE "Booking" AS b
SET "paymentDueAt" = LEAST(now() + interval '30 minutes', e."startsAt")
FROM "Event" AS e
WHERE b."eventId" = e."id"
  AND b."status" = 'pending';
