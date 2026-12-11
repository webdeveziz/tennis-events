-- Цена участия на момент записи: игрок не платит больше, чем видел при записи.
ALTER TABLE "Booking" ADD COLUMN     "priceKopecks" INTEGER;

-- Уже существующим броням — нынешняя цена их события. Точной цены на момент
-- записи у них не сохранилось, а текущая — то, что они и так платили бы.
UPDATE "Booking" AS b
SET "priceKopecks" = e."priceKopecks"
FROM "Event" AS e
WHERE b."eventId" = e."id";
