-- Отметка «игрок отдал деньги администратору на месте». Ставит организатор
-- события; у старых броней отметки нет — значение null, заполнять нечем.
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "onsitePaidAt" TIMESTAMPTZ(3);
